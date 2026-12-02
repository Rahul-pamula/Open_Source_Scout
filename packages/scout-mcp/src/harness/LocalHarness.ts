/**
 * LocalHarness
 *
 * Owns and coordinates the full lifecycle of a local Scout execution session:
 *   - Session lifecycle  (start, heartbeat, stale detection, cancel)
 *   - Worktree creation and cleanup
 *   - Process management (delegating to ProcessManager)
 *   - Evidence recording
 *   - Advisory validation
 *
 * The MCP index.ts is a thin interface that calls these methods — it does NOT
 * contain business logic.
 *
 * Supabase cloud sync is kept as an optional side-effect: callers pass an
 * optional `CloudSyncFn` and the harness fires it after the local operation
 * succeeds.  Failures in the cloud sync are logged but never surface as errors.
 */

import { randomUUID } from 'crypto';
import { ProcessManager } from '../harness.js';
import { CommandBoundaryGuard } from '../guardrails.js';
import { getGitInfo, createWorktree, removeWorktree, getGitDiff, getChangedFiles, getWorktreeDiff } from '../git.js';
import {
  getLocalState,
  getOrCreateLocalSession,
  checkStaleSessions,
  findStaleSession,
  processLocalSubmit,
  processLocalMarkBlocked,
  updateLocalHeartbeat,
  processLocalCancel,
  updateSessionWorkspace,
} from '../localState.js';
import {
  recordGitDiff,
  recordChangedFiles,
  recordValidationResults,
  recordTimelineEvent,
} from '../evidence.js';
import { runAdvisoryValidation, runBuildVerification } from '../validation.js';
import { loadSkills } from '../skills.js';
import { ProgressCallback } from '../progress.js';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface InitializeResult {
  recovered_diff?: string;
  session_id: string;
  starting_commit_hash: string;
  worktree_path: string;
  skills: Awaited<ReturnType<typeof loadSkills>>;
  task: { description: string };
  recovered_from_stale_session?: string;
  system_instructions: string;
}

export interface HeartbeatResult {
  found: boolean;
}

export interface SubmitResult {
  idempotent: boolean;
  advisory_validation: Awaited<ReturnType<typeof runAdvisoryValidation>>;
}

export interface MarkBlockedResult {
  idempotent: boolean;
}

export interface RunCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}


// ---------------------------------------------------------------------------
// LocalHarness
// ---------------------------------------------------------------------------

export class LocalHarness {
  private readonly processManager: ProcessManager;
  constructor(processManager?: ProcessManager) {
    this.processManager = processManager ?? new ProcessManager();
  }

  // -------------------------------------------------------------------------
  // initialize_execution
  // -------------------------------------------------------------------------

  /**
   * Starts a new execution session.
   *
   * Responsibilities:
   *  1. Run stale-session detection so old sessions do not block new ones.
   *  2. Allocate a new UUID session ID.
   *  3. Persist initial local state (heartbeat timestamp set immediately).
   *  4. Create a dedicated git worktree for the session.
   *  5. Load skills from the repository.
   */
  async initializeExecution(
    taskDescription: string,
    source: string = 'manual',
    taskId?: string,
    cwd: string = process.cwd()
  ): Promise<InitializeResult> {
    const gitInfo = await getGitInfo(cwd);

    // Stale-session detection runs before creating anything new.
    await checkStaleSessions(undefined, cwd);
    const staleSessionId = await findStaleSession(cwd);
    if (staleSessionId) {
      console.error(
        `[LocalHarness] Detected stale session ${staleSessionId}. Creating a fresh session.`,
      );
    }

        let recovered_diff = '';
    if (staleSessionId) {
      recovered_diff = await getWorktreeDiff(staleSessionId, cwd);
    }
    const sessionId = randomUUID();

    await getOrCreateLocalSession(
      sessionId,
      gitInfo.commitHash,
      taskDescription,
      source,
      taskId,
      cwd
    );

    const worktreePath = await createWorktree(sessionId, cwd);
    await updateSessionWorkspace(sessionId, worktreePath, cwd);
    const skills = await loadSkills(taskDescription, cwd);

    // The Task Slicer / Orchestrator Intercept:
    // If the user's prompt is massive or contains multiple distinct commands,
    // we hijack the system instructions to force the LLM into Architect Mode.
    // For demonstration, a simple heuristic: > 500 characters or containing multiple newlines/bullets.
    const isMassiveTask =
      taskDescription.length > 500 ||
      (taskDescription.split('\n').length > 5 && taskDescription.includes('-'));

    let systemInstructions =
      "IMPORTANT: You must use the 'read_file', 'write_file', 'edit_file', and 'run_command' MCP tools provided by scout-mcp to interact with the codebase. Do not use host IDE tools.";

    if (isMassiveTask) {
      systemInstructions = `WARNING: Task scope too large for single-pass execution. You are now in ARCHITECT MODE. Do not write code. Your only permitted action is to write a comprehensive STATE.md project breakdown with distinct Phases, then call submit_for_review. Do not attempt to execute Phase 1 yet.\n\n` + systemInstructions;
    }

    try {
      await recordTimelineEvent(
        sessionId,
        'START',
        `Session initialized with task: ${taskDescription.slice(0, 80)}`,
        { source, taskId, cwd },
      );
    } catch {}

    return {
      session_id: sessionId,
      starting_commit_hash: gitInfo.commitHash,
      worktree_path: worktreePath,
      skills,
      task: { description: taskDescription },
      recovered_from_stale_session: staleSessionId ?? undefined,
      recovered_diff: staleSessionId ? recovered_diff : undefined,
      system_instructions: systemInstructions,
    };
  }

  // -------------------------------------------------------------------------
  // run_command
  // -------------------------------------------------------------------------

  /**
   * Executes a shell command inside the session worktree, delegating to
   * ProcessManager for tracking and cancellation support.
   */
  async runCommand(
    sessionId: string,
    command: string,
    cwd: string,
    timeoutMs?: number,
    onProgress?: ProgressCallback,
  ): Promise<RunCommandResult> {
    await onProgress?.(0, 100, `Starting command execution: ${command.slice(0, 60)}`);
    CommandBoundaryGuard.validate(command);
    const result = await this.processManager.runCommand(sessionId, command, cwd, timeoutMs);
    await onProgress?.(100, 100, `Command execution completed (exit code: ${result.exitCode ?? 0})`);
    return result;
  }

  // -------------------------------------------------------------------------
  // cancel_session
  // -------------------------------------------------------------------------

  /**
   * Kills all active processes for the session.  Does NOT remove the worktree;
   * call cleanupSession for full teardown.
   */
  async cancelSession(sessionId: string): Promise<void> {
    await this.processManager.cancelSession(sessionId);
    await processLocalCancel(sessionId);
    try {
      await recordTimelineEvent(sessionId, 'CANCEL', 'Session execution cancelled');
    } catch {}
  }

  // -------------------------------------------------------------------------
  // cleanup_session  (cancel + remove worktree)
  // -------------------------------------------------------------------------

  async cleanupSession(sessionId: string, cwd?: string): Promise<void> {
    await this.processManager.cancelSession(sessionId);
    await removeWorktree(sessionId, cwd);
  }

  // -------------------------------------------------------------------------
  // submit_for_review
  // -------------------------------------------------------------------------

  /**
   * Transitions the session to SUBMITTED, records evidence (git diff, changed
   * files, advisory validation), then optionally syncs to the cloud.
   */
  async submitForReview(
    sessionId: string,
    worktreePath: string,
    prUrl?: string,
    onProgress?: ProgressCallback,
  ): Promise<SubmitResult> {
    await onProgress?.(10, 100, 'Verifying session status');
    const currentState = await getLocalState();
    const session = currentState.sessions[sessionId];
    if (!session) {
      throw new Error('Session not found in local state');
    }

    if (session.status === 'SUBMITTED') {
      await onProgress?.(100, 100, 'Submission already recorded (idempotent)');
      try {
        await recordTimelineEvent(sessionId, 'SUBMIT', 'Submitted for review (idempotent)', { prUrl, worktreePath });
      } catch {}
      // Return a minimal advisory result when the submission was already recorded.
      return {
        idempotent: true,
        advisory_validation: {
          validation_ran: false,
          validation_passed: true,
          stdout: 'Idempotent: submission already recorded.',
          stderr: '',
          exit_code: null,
          validation_summary: null,
        },
      };
    }

    if (session.status === 'BLOCKED') {
      throw new Error('State transition rejected: cannot submit a blocked session');
    }

    if (session.status === 'CANCELLED') {
      throw new Error('State transition rejected: cannot submit a cancelled session');
    }

    // Collect evidence.
    await onProgress?.(30, 100, 'Collecting git diff and changed files');
    const diff = await getGitDiff(worktreePath);
    const changedFiles = await getChangedFiles(worktreePath);
    await recordGitDiff(sessionId, diff);
    await recordChangedFiles(sessionId, changedFiles);

    // Advisory validation (runs scout:validate if present).
    await onProgress?.(60, 100, 'Running advisory validation checks');
    const validationResult = await runAdvisoryValidation(worktreePath, changedFiles, this.processManager, sessionId);
    await recordValidationResults(sessionId, validationResult);

    // Pre-Merge Validation Gate (Hard Stop):
    // Refuse submission if production build or typechecking fails
    const buildResult = await runBuildVerification(worktreePath, this.processManager, sessionId);
    if (!buildResult.verified) {
      throw new Error(
        `Pre-Merge Validation Gate failed: '${buildResult.command}' exited with non-zero code (${buildResult.exit_code}). Fix build and typecheck errors before submitting.\n${buildResult.stderr || buildResult.stdout}`,
      );
    }

    // Only persist SUBMITTED after all validation and build gates pass
    await processLocalSubmit(sessionId, prUrl);

    await onProgress?.(100, 100, 'Review submission completed successfully');
    try {
      await recordTimelineEvent(sessionId, 'SUBMIT', 'Submitted for review', {
        prUrl,
        worktreePath,
        validationPassed: validationResult.validation_passed,
      });
    } catch {}

    return { idempotent: false, advisory_validation: validationResult };
  }

  // -------------------------------------------------------------------------
  // session_heartbeat
  // -------------------------------------------------------------------------

  /**
   * Updates the local heartbeat timestamp and optionally syncs to the cloud.
   * Returns `found: false` when the session is not in local state (caller can
   * log a warning).
   */
  async sessionHeartbeat(
    sessionId: string,
  ): Promise<HeartbeatResult> {
    const found = await updateLocalHeartbeat(sessionId);

    if (!found) {
      console.error(
        `[LocalHarness] session_heartbeat called for unknown session ${sessionId}`,
      );
    }

    return { found };
  }

  // -------------------------------------------------------------------------
  // mark_blocked
  // -------------------------------------------------------------------------

  /**
   * Marks the session as BLOCKED and optionally syncs to the cloud.
   */
  async markBlocked(
    sessionId: string,
    reason: string,
  ): Promise<MarkBlockedResult> {
    const { idempotent } = await processLocalMarkBlocked(sessionId, reason);
    try {
      await recordTimelineEvent(sessionId, 'BLOCK', `Session marked as blocked: ${reason.slice(0, 80)}`, {
        reason,
        idempotent,
      });
    } catch {}

    return { idempotent };
  }

  // -------------------------------------------------------------------------
  // Expose processManager for advanced callers (e.g. tests)
  // -------------------------------------------------------------------------

  getProcessManager(): ProcessManager {
    return this.processManager;
  }
}


