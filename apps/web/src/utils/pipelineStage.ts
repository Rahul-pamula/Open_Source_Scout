import type { Task } from '../types';

export type PipelineStage = 'saved' | 'claimed' | 'assigned' | 'review' | 'merged' | 'dropped';
export const pipelineStages: Record<
  PipelineStage,
  { label: string; description: string; color: string }
> = {
  saved: {
    label: 'Saved',
    description: 'Your shortlist. Saving an issue does not post a comment or request assignment.',
    color: 'text-zinc-600 bg-zinc-100',
  },
  claimed: {
    label: 'Claimed',
    description: 'Requests sent. Wait for the maintainer to assign you before starting work.',
    color: 'text-amber-700 bg-amber-50',
  },
  assigned: {
    label: 'Assigned',
    description: 'Your work in progress. Link your pull request when it is ready for review.',
    color: 'text-blue-700 bg-blue-50',
  },
  review: {
    label: 'Review',
    description: 'Pull requests awaiting feedback. Keep the conversation moving on GitHub.',
    color: 'text-violet-700 bg-violet-50',
  },
  merged: {
    label: 'Merged',
    description: 'Your contribution history. Capture what you learned while it is still fresh.',
    color: 'text-emerald-700 bg-emerald-50',
  },
  dropped: {
    label: 'Dropped',
    description: 'Issues you set aside. Restore one whenever you are ready to return.',
    color: 'text-zinc-600 bg-zinc-100',
  },
};

export function pipelineStage(task: Task): PipelineStage {
  if (task.state === 'REJECTED') return 'dropped';
  if (task.state === 'COMPLETED') return 'merged';
  if (
    task.state === 'REVIEW' ||
    (task.state === 'ASSIGNED' && task.contribution_checklist?.under_review)
  )
    return 'review';
  if (task.state === 'ASSIGNED') return 'assigned';
  if (task.state === 'ENGAGED') return 'claimed';
  return 'saved';
}

export function safeWebUrl(value?: string): string | undefined {
  try {
    const url = new URL(value || '');
    return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}
