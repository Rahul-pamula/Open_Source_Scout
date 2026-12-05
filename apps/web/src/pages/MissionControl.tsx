import { useState, useEffect, useRef, useCallback } from 'react';
import { pipelineStage } from '../utils/pipelineStage';
import { edgeError } from '../services/edgeError';
import { fetchPipelineRecords } from '../services/pipelineService';
import { useAuth } from '../contexts/AuthContext';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import type { Task } from '../types';
import {
  Loader2,
  Activity,
  Bookmark,
  Search,
  Terminal,
  Eye,
  PartyPopper,
  CheckCircle2,
  XCircle,
  ArchiveX,
  Plus,
  Zap,
} from 'lucide-react';
import { useSearchParams, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { AddIssueDialog } from '../components/AddIssueDialog';
import { AutoClaimDialog } from '../components/AutoClaimDialog';
import { DossierPanel } from '../components/DossierPanel';
import { useIssueDiscovery } from '../hooks/useIssueDiscovery';

type Toast = { id: number; type: 'success' | 'error'; message: string };

export function MissionControl() {
  const location = useLocation();
  const navigate = useNavigate();
  const [action, setAction] = useState<'add' | 'auto' | null>(null);
  const { session, user, userProfile: authProfile } = useAuth();

  const userProfile = authProfile;

  // -- Tracking State (Active Pipeline) --
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ lastSynced: string | null; error: string | null }>(
    {
      lastSynced: null,
      error: null,
    },
  );

  const [trackedIssues, setTasks] = useState<Task[]>([]);
  const [isTrackingLoading, setIsTrackingLoading] = useState(true);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  const [pendingIssues, setPendingIssues] = useState<Record<string, number>>({});
  const pendingIssuesRef = useRef<Record<string, number>>({});
  const pipelineVersionRef = useRef(0);

  const setIssuePending = (id: string, reqId: number | null) => {
    setPendingIssues((prev) => {
      const next = { ...prev };
      if (reqId === null) {
        delete next[id];
      } else {
        next[id] = reqId;
      }
      pendingIssuesRef.current = next;
      return next;
    });
    pipelineVersionRef.current += 1;
  };

  // -- Toast Notifications --
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = useRef(0);
  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  useEffect(() => {
    if (user?.id) void fetchPipeline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const {
    scoutedIssues,
    setScoutedIssues,
    isDiscovering,
    discoveryStatus,
    discoveryError,
    discoveryNeedsReconnect,
    lastScanTime,
    activeQueryTelemetry,
    handleDiscover,
  } = useIssueDiscovery({
    userProfile,
    authExperienceLevel: authProfile?.experience_level,
    authSkills: authProfile?.skills,
    trackedIssues,
    onNotify: showToast,
  });

  // Review the thread and the exact comment before requesting assignment.
  const handleClaimIssue = async (githubUrl: string) => {
    openDossier(githubUrl);
  };

  // --- Tracking Logic (From Operations) ---
  const fetchPipeline = async () => {
    if (!session?.access_token || !user) return;

    // Capture version to prevent overwriting optimistic state with stale fetch data
    const currentVersion = pipelineVersionRef.current;

    try {
      if (trackedIssues.length === 0) {
        setIsTrackingLoading(true);
      }

      const allRecords = await fetchPipelineRecords(user.id);
      const recordMap = new Map<string, any>();

      for (const t of allRecords) {
        const key = t.github_issue_url || t.external_url || t.id;
        if (!key) continue;
        const existing = recordMap.get(key);
        if (!existing) {
          recordMap.set(key, t);
        } else {
          // Merge prefer newer or non-null fields
          recordMap.set(key, { ...existing, ...t });
        }
      }

      if (currentVersion !== pipelineVersionRef.current) {
        // An optimistic update happened while we were fetching!
        // Discard this stale response.
        return;
      }

      const normalizedData: Task[] = Array.from(recordMap.values()).map((t: any) => ({
        ...t,
        external_url: t.external_url || t.github_issue_url || '',
        github_issue_url: t.github_issue_url || t.external_url || '',
        interview_notes_url:
          t.interview_notes_url || t.contribution_checklist?.interview_notes_url || '',
      }));
      setTasks(normalizedData);
      setTrackingError(null);
    } catch (err: any) {
      console.error('Failed to load tracking:', err);
      setTrackingError('Failed to load tracking data');
    } finally {
      setIsTrackingLoading(false);
    }
  };

  const handleSync = async () => {
    if (isSyncing || !user) return;

    setIsSyncing(true);
    setSyncStatus({ ...syncStatus, error: null });

    try {
      const { data, error } = await supabase.functions.invoke('sync', {
        headers: getGitHubTokenHeaders(),
        body: {},
        signal: AbortSignal.timeout(55000),
      });
      if (error) throw new Error(await edgeError(error));
      if (data?.errors?.length)
        showToast(
          'error',
          `${data.errors.length} issues could not be checked. Open an issue to retry.`,
        );

      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSyncStatus({ lastSynced: now, error: null });

      // Refresh UI with latest data
      await fetchPipeline();
    } catch (err: any) {
      console.error('Sync failed:', err);
      setSyncStatus({ ...syncStatus, error: err.message || 'Sync failed.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveToPipeline = async (issueId: string) => {
    if (!session?.access_token || !user) return;
    const issueToSave = scoutedIssues.find((i) => i.id === issueId);
    if (!issueToSave) return;

    try {
      const { error: trackError } = await supabase.functions.invoke('tracking', {
        body: {
          action: 'save',
          issueData: {
            external_url: issueToSave.url,
            github_issue_url: issueToSave.url,
            external_id: issueToSave.id.toString(),
            platform: 'github',
            title: issueToSave.title,
            repo_name: issueToSave.repoName,
            match_score: issueToSave.evaluation?.matchScore,
          },
        },
      });

      if (trackError) throw new Error('Failed to save issue: ' + trackError.message);

      // Remove from scouted list and refresh pipeline
      setScoutedIssues((prev) => prev.filter((i) => i.id !== issueId));
      await fetchPipeline();
      showToast('success', 'Issue added to Saved.');
    } catch (err: any) {
      console.error(err);
      showToast('error', '❌ Error saving issue. It may already be tracked.');
    }
  };

  const handleUpdateState = async (trackedId: string, newState: import('../types').IssueState) => {
    if (pendingIssuesRef.current[trackedId]) return; // Prevent concurrent modifications on same issue

    const issueToUpdate = trackedIssues.find((i) => i.id === trackedId);
    if (!issueToUpdate) return;

    const previousTask = issueToUpdate;
    const reqId = Date.now();

    // 1. Optimistically update local state immediately
    setTasks((prev) =>
      prev.map((i) =>
        i.id === trackedId
          ? {
              ...i,
              state: newState === 'REVIEW' ? 'ASSIGNED' : newState,
              contribution_checklist: {
                ...i.contribution_checklist,
                under_review: newState === 'REVIEW',
                state_source: 'user',
              },
            }
          : i,
      ),
    );
    setIssuePending(trackedId, reqId);

    try {
      // 2. Persist to backend
      const { error } = await supabase.functions.invoke('tracking', {
        body: { action: 'update_state', id: trackedId, state: newState },
      });
      if (error) throw new Error(error.message);
      // The server commits status and review metadata in one transaction.
    } catch (err: any) {
      console.error('State update failed:', err);
      // 3. Rollback on failure ONLY if this request is still the active one
      if (pendingIssuesRef.current[trackedId] === reqId) {
        setTasks((prev) => prev.map((i) => (i.id === trackedId ? previousTask : i)));
        showToast('error', 'Failed to update state: ' + err.message);
        // Explicitly increment version on rollback to invalidate fetches
        pipelineVersionRef.current += 1;
      }
      throw err;
    } finally {
      if (pendingIssuesRef.current[trackedId] === reqId) {
        setIssuePending(trackedId, null);
      }
    }
  };

  const handleUpdateChecklist = async (trackedId: string, checklist: any) => {
    if (pendingIssuesRef.current[trackedId]) return;

    const issueToUpdate = trackedIssues.find((i) => i.id === trackedId);
    if (!issueToUpdate) return;

    const previousChecklist = issueToUpdate.contribution_checklist;
    const reqId = Date.now();

    // 1. Optimistically update local state immediately
    setTasks((prev) =>
      prev.map((i) => (i.id === trackedId ? { ...i, contribution_checklist: checklist } : i)),
    );
    setIssuePending(trackedId, reqId);

    try {
      // 2. Persist to backend
      const { error } = await supabase.functions.invoke('tracking', {
        body: { action: 'update_checklist', id: trackedId, checklist },
      });
      if (error) throw new Error(error.message);
    } catch (err: any) {
      console.error('Checklist update failed:', err);
      // 3. Rollback on failure ONLY if this request is still the active one
      if (pendingIssuesRef.current[trackedId] === reqId) {
        setTasks((prev) =>
          prev.map((i) =>
            i.id === trackedId ? { ...i, contribution_checklist: previousChecklist } : i,
          ),
        );
        showToast('error', 'Failed to update checklist: ' + err.message);
        pipelineVersionRef.current += 1;
      }
      throw err;
    } finally {
      if (pendingIssuesRef.current[trackedId] === reqId) {
        setIssuePending(trackedId, null);
      }
    }
  };

  const handleUpdateNotesUrl = async (trackedId: string, notesUrl: string) => {
    if (pendingIssuesRef.current[trackedId]) return;

    const issueToUpdate = trackedIssues.find((i) => i.id === trackedId);
    if (!issueToUpdate) return;

    const previousNotesUrl = issueToUpdate.interview_notes_url;
    const previousChecklist = issueToUpdate.contribution_checklist;
    const updatedChecklist = {
      ...(previousChecklist || {}),
      interview_notes_url: notesUrl,
    };
    const reqId = Date.now();

    // 1. Optimistically update local state immediately
    setTasks((prev) =>
      prev.map((i) =>
        i.id === trackedId
          ? { ...i, interview_notes_url: notesUrl, contribution_checklist: updatedChecklist }
          : i,
      ),
    );
    setIssuePending(trackedId, reqId);

    try {
      // 2. Persist to backend
      const { error } = await supabase.functions.invoke('tracking', {
        body: {
          action: 'update_checklist',
          id: trackedId,
          checklist: updatedChecklist,
          interview_notes_url: notesUrl,
        },
      });
      if (error) throw new Error(error.message);
      if (!notesUrl) {
        showToast('success', 'Interview prep doc link removed.');
      } else {
        showToast('success', 'Interview prep doc linked successfully!');
      }
    } catch (err: any) {
      console.error('Notes URL update failed:', err);
      // 3. Rollback on failure
      if (pendingIssuesRef.current[trackedId] === reqId) {
        setTasks((prev) =>
          prev.map((i) =>
            i.id === trackedId
              ? {
                  ...i,
                  interview_notes_url: previousNotesUrl,
                  contribution_checklist: previousChecklist,
                }
              : i,
          ),
        );
        showToast('error', 'Failed to save notes link: ' + err.message);
        pipelineVersionRef.current += 1;
      }
      throw err;
    } finally {
      if (pendingIssuesRef.current[trackedId] === reqId) {
        setIssuePending(trackedId, null);
      }
    }
  };

  // --- URL State (Dossier Side Panel) ---
  const [searchParams, setSearchParams] = useSearchParams();
  const issueParam = searchParams.get('issue'); // expected format: owner/repo/number

  let dossierProps: { owner: string; repo: string; number: string } | null = null;
  if (issueParam) {
    const parts = issueParam.split('/');
    if (parts.length === 3) {
      dossierProps = { owner: parts[0], repo: parts[1], number: parts[2] };
    }
  }

  const closeDossier = useCallback(() => {
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const openDossier = (githubUrl: string) => {
    // Extract owner/repo/number from https://github.com/owner/repo/issues/number
    try {
      const url = new URL(githubUrl);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 4 && parts[2] === 'issues') {
        const [owner, repo, , number] = parts;
        setSearchParams({ issue: `${owner}/${repo}/${number}` });
      } else {
        console.error('Invalid GitHub issue URL format:', githubUrl);
      }
    } catch (e) {
      console.error('Failed to parse GitHub URL:', githubUrl);
    }
  };

  // --- Render ---
  if (!session) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="text-zinc-300 animate-spin mb-4" />
        <p className="text-zinc-500 font-mono">Authentication required.</p>
      </div>
    );
  }

  // Time formatting helper
  const getTimeAgo = (timestamp: number) => {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600)
      return `${Math.floor(seconds / 60)} minute${Math.floor(seconds / 60) === 1 ? '' : 's'} ago`;
    return `${Math.floor(seconds / 3600)} hours ago`;
  };

  const ctx: import('./MissionControlContext').MissionControlContextType = {
    userProfile,
    scoutedIssues,
    isDiscovering,
    discoveryStatus,
    discoveryError,
    discoveryNeedsReconnect,
    lastScanTime,
    handleDiscover,
    trackedIssues,
    isTrackingLoading,
    trackingError,
    pendingIssues,
    handleSaveToPipeline,
    openDossier,
    claimingIssueUrl: null,
    handleClaimIssue,
    handleUpdateState,
    handleUpdateChecklist,
    handleUpdateNotesUrl,
    isSyncing,
    syncStatus,
    handleSync,
    fetchPipeline,
  };

  return (
    <div className="max-w-7xl mx-auto pb-12 w-full">
      {/* Toast Notifications */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg text-white text-sm font-medium pointer-events-auto animate-fade-in-up transition-all ${
              t.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
            }`}
          >
            {t.type === 'success' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
            {t.message}
          </div>
        ))}
      </div>

      {/* Sticky Header + Tabs */}
      <div className="sticky top-14 md:top-0 z-20 bg-zinc-50/95 backdrop-blur-sm pb-3 pt-1">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-between sm:items-center mb-4 gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
              Mission Control
            </h1>
            <p className="text-zinc-500 text-xs sm:text-sm mt-0.5 hidden sm:block">
              Find your next contribution. Follow it through to merge.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setAction('add')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Plus size={14} /> Add issue
            </button>
            <button
              onClick={() => setAction('auto')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Zap size={14} /> Auto-claim
            </button>
          </div>
          {/* Agent Status & Sync */}
          <div className="flex items-center justify-between sm:justify-end gap-2.5">
            <div className="inline-flex items-center gap-2 bg-white border border-zinc-200 rounded-full px-3 py-1.5 shadow-xs">
              {isDiscovering ? (
                <Loader2 size={13} className="text-emerald-600 animate-spin" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              )}
              <span className="font-mono text-[11px] font-semibold text-zinc-700 uppercase tracking-wider">
                {isDiscovering ? 'Scanning' : 'Ready'}
              </span>
              <span className="text-zinc-300 hidden sm:inline">|</span>
              <span className="font-mono text-[11px] text-zinc-500 hidden sm:inline">
                Last scan: {lastScanTime ? getTimeAgo(lastScanTime) : 'Never'}
              </span>
            </div>
            <button
              onClick={handleSync}
              disabled={isSyncing}
              className="text-xs font-medium border border-zinc-200 bg-white text-zinc-700 px-3.5 py-1.5 hover:bg-zinc-50 hover:border-zinc-300 disabled:opacity-50 rounded-lg shadow-xs transition-colors"
            >
              {isSyncing ? 'Syncing...' : 'Sync GitHub'}
            </button>
          </div>
        </div>

        {/* Development Query Telemetry Inspector */}
        {import.meta.env.DEV && activeQueryTelemetry && (
          <div className="mb-3 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 font-mono text-xs flex items-center gap-2 overflow-x-auto shadow-sm">
            <span className="bg-emerald-500/20 text-emerald-400 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded tracking-wider whitespace-nowrap">
              DEV TELEMETRY
            </span>
            <span className="text-zinc-400 text-[11px] truncate flex-1">
              {activeQueryTelemetry}
            </span>
            <span className="text-zinc-500 text-[10px] whitespace-nowrap">
              Candidates: {scoutedIssues.length}
            </span>
          </div>
        )}

        {/* Workflow Tabs */}
        <div className="bg-white border border-zinc-200 rounded-xl p-1.5 shadow-sm flex gap-1 overflow-x-auto">
          {[
            { to: '/app/discovery', label: 'Discovery', icon: Search, count: scoutedIssues.length },
            ...(
              [
                ['saved', 'Saved', Bookmark],
                ['claimed', 'Claimed', Activity],
                ['assigned', 'Assigned', Terminal],
                ['review', 'Review', Eye],
                ['merged', 'Merged', PartyPopper],
                ['dropped', 'Dropped', ArchiveX],
              ] as const
            ).map(([stage, label, icon]) => ({
              to: `/app/${stage === 'claimed' ? 'automation' : stage}`,
              label,
              icon,
              count: trackedIssues.filter((task) => pipelineStage(task) === stage).length,
            })),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = location.pathname.includes(tab.to.replace('/app', ''));
            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  active
                    ? 'bg-zinc-900 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/80'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`ml-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-zinc-700 text-zinc-100' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {syncStatus.error && (
        <p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {syncStatus.error}
        </p>
      )}
      {syncStatus.lastSynced && (
        <p role="status" className="mb-2 text-xs text-zinc-500">
          GitHub checked at {syncStatus.lastSynced}
        </p>
      )}
      {/* Main Content Area */}
      <Outlet context={ctx} />

      {action === 'add' && (
        <AddIssueDialog
          onClose={() => setAction(null)}
          onSaved={async () => {
            await fetchPipeline();
            navigate('/app/saved');
          }}
        />
      )}
      {action === 'auto' && (
        <AutoClaimDialog
          issues={scoutedIssues}
          tracked={trackedIssues}
          defaultDraft={
            userProfile?.custom_comment_enabled
              ? userProfile.custom_comment_text || undefined
              : undefined
          }
          onClose={() => setAction(null)}
          onUpdated={fetchPipeline}
          onDiscover={() => {
            setAction(null);
            navigate('/app/discovery');
          }}
        />
      )}
      {/* Dossier Side Panel Overlay */}
      {dossierProps && (
        <DossierPanel
          key={`${dossierProps.owner}/${dossierProps.repo}/${dossierProps.number}`}
          trackedIssue={trackedIssues.find(
            (task) =>
              (task.external_url || task.github_issue_url) ===
              `https://github.com/${dossierProps.owner}/${dossierProps.repo}/issues/${dossierProps.number}`,
          )}
          owner={dossierProps.owner}
          repo={dossierProps.repo}
          number={dossierProps.number}
          onClose={closeDossier}
          onUpdated={fetchPipeline}
        />
      )}
    </div>
  );
}
