import { HttpError } from './httpError.ts';

export function assertRequestEligibility(issue: {
  state?: string; pull_request?: unknown; assignees?: unknown[]; comments?: number;
}, intent: string, requireUncontested: boolean) {
  if (issue.state !== 'open' || issue.pull_request) {
    throw new HttpError(400, 'Choose an open GitHub issue.');
  }
  if (['REQUEST_ASSIGNMENT', 'EXPRESS_INTEREST'].includes(intent) && issue.assignees?.length) {
    throw new HttpError(409, 'This issue is already assigned. No comment was posted.');
  }
  if (requireUncontested && (issue.comments !== 0 || issue.assignees?.length)) {
    throw new HttpError(409, 'This issue is no longer a fresh, unassigned match. No comment was posted.');
  }
}
