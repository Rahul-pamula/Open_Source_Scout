export * from './types/user';
export * from './types/skills';
export * from './types/relevance';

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
  language?: string | null;
  repositoryTopics?: string[];
}

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export interface EvaluationResult {
  matchScore: number;
  intent: string;
  explanation: string;
  difficulty: DifficultyLevel;
  estimatedEffort: string;
}

// A combined type for the UI to consume
export type ContestationLevel = 'uncontested' | 'low-competition' | 'contested';

export interface ContestationAssessment {
  level: ContestationLevel;
  isContested: boolean;
  claimant?: string;
  matchedPhrase?: string;
  confidence: number;
  reason: string;
}

// A combined type for the UI to consume
export interface ScoutedIssue extends NormalizedIssue {
  evaluation?: EvaluationResult;
  relevanceScore?: number;
  relevanceBreakdown?: import('./types/relevance').RelevanceScoreBreakdown;
  contestation?: ContestationAssessment;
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

export type IssueState =
  | 'DISCOVERED'
  | 'EVALUATED'
  | 'DRAFTED'
  | 'REVIEW'
  | 'ENGAGED'
  | 'ASSIGNED'
  | 'COMPLETED'
  | 'REJECTED';

export type TaskPlatform = 'github' | 'jira' | 'linear' | 'manual';

export interface ContributionChecklist {
  under_review?: boolean;
  interview_notes_url?: string;
  [key: string]: any;
}

export interface Task {
  id: string;
  user_id: string;
  platform: TaskPlatform;
  external_id: string;
  external_url: string;
  github_issue_url?: string;
  title: string;
  description?: string;
  repo_name?: string;
  repo_clone_url?: string;
  priority?: string;
  labels?: string[];
  state: IssueState;
  match_score?: number;
  comment_status?: 'saved' | 'pending' | 'uncertain' | 'confirmed';
  agent_status?: string;
  agent_ide?: string;
  pr_url?: string;
  interview_notes_url?: string;
  integration_id?: string;
  created_at: string;
  updated_at: string;
  // retained for frontend backwards compatibility
  contribution_checklist?: ContributionChecklist | any;
}
