export interface NormalizedIssue {
  id: string;
  url: string;
  title: string;
  body: string;
  repoName: string;
  repoUrl: string;
  state: string;
  isAssigned: boolean;
  labels: string[];
  createdAt: string;
  updatedAt?: string;
  commentsCount?: number;
  repoStars?: number;
  repositoryTopics?: string[];
  language?: string | null;
}

export interface NormalizedRepo {
  fullName: string;
  stars: number;
  language: string | null;
  topics: string[];
  pushedAt: string;
}

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export interface EvaluationResult {
  matchScore: number;
  intent: string;
  explanation: string;
  difficulty: DifficultyLevel;
  estimatedEffort: string;
}

export interface NormalizedComment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export type ClaimStatusType = 'NONE' | 'INTEREST_EXPRESSED' | 'MAINTAINER_ASSIGNED' | 'UNCERTAIN';

export interface ClaimResult {
  claimStatus: ClaimStatusType;
  claimant?: string;
  confidence: number;
  evidence?: string;
}

export type IssueState = 'QUEUED' | 'ACTIVE' | 'PAUSED' | 'CANCEL_REQUESTED' | 'STOPPING' | 'CANCELLED' | 'BLOCKED' | 'FAILED' | 'COMPLETED' | 'SUBMITTED';

export type TaskPlatform = 'github' | 'jira' | 'linear' | 'manual';

export interface Task {
  id: string;
  user_id: string;
  platform: TaskPlatform;
  external_id: string;
  external_url: string;
  title: string;
  description?: string;
  repo_name?: string;
  repo_clone_url?: string;
  priority?: string;
  labels?: string[];
  state: IssueState;
  match_score?: number;
  needs_attention?: boolean;
  agent_status?: string;
  agent_ide?: string;
  pr_url?: string;
  integration_id?: string;
  created_at: string;
  updated_at: string;
  // retained for frontend backwards compatibility
  contribution_checklist?: any;
}

export type EngagementIntent = 'REQUEST_ASSIGNMENT' | 'PROPOSE_SOLUTION' | 'ASK_CLARIFICATION' | 'EXPRESS_INTEREST';

export interface DraftResult {
  intent: EngagementIntent;
  draft: string;
  reasoning: string;
}

export type AutonomyLevel = 'L1' | 'L2' | 'L3';

export interface AutonomyPolicy {
  level: AutonomyLevel;
  enabled: boolean; // kill switch
  allowedRepositories: string[];
  allowedIntents: EngagementIntent[];
  minimumMatchScore: number;
  maximumDailyEngagements: number;
  cooldownMinutes: number;
  requireNoClaimant: boolean;
}

export interface GitHubSnapshot {
  trackedIssueId: string;
  githubIssueUrl: string;
  state: 'open' | 'closed';
  stateReason: string | null;
  assignees: string[];
  comments: NormalizedComment[];
  relatedPullRequests: {
    url: string;
    state: 'open' | 'closed' | 'merged';
    author: string;
  }[];
}

export interface SyncHealth {
  last_sync_started: string | null;
  last_sync_completed: string | null;
  last_sync_failed: string | null;
  issues_checked: number;
  errors: string | null;
  api_requests_made: number;
}

export type ReconciliationEventType = 
  | 'ISSUE_ASSIGNED' 
  | 'MAINTAINER_RESPONDED' 
  | 'PR_OPENED' 
  | 'PR_MERGED' 
  | 'ISSUE_COMPLETED' 
  | 'ISSUE_REJECTED';

export interface ReconciliationEvent {
  id: string;
  tracked_issue_id: string;
  event_type: ReconciliationEventType;
  previous_state: string;
  new_state: string;
  metadata?: any;
  created_at: string;
}

export type MilestoneType = 
  | 'STARTED' 
  | 'FORKED' 
  | 'COMMENTED' 
  | 'ACTIVE' 
  | 'PR_OPENED' 
  | 'PR_REVIEWED' 
  | 'PR_MERGED' 
  | 'COMPLETED';

export type MilestoneSource = 'github' | 'user';

export interface ContributionMilestone {
  id: string;
  tracked_issue_id: string;
  milestone_type: MilestoneType;
  source: MilestoneSource;
  metadata?: any;
  completed_at: string;
}
