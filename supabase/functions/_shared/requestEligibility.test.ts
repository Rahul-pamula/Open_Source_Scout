import { assertRequestEligibility } from './requestEligibility.ts';
import { HttpError } from './httpError.ts';

Deno.test('auto-claim rechecks live assignment, comments, state, and issue type before reserving', () => {
  for (const issue of [
    { state: 'closed', comments: 0 },
    { state: 'open', comments: 0, pull_request: {} },
    { state: 'open', comments: 0, assignees: [{ login: 'another-contributor' }] },
    { state: 'open', comments: 1 },
    { state: 'open' },
  ]) {
    let rejected = false;
    try { assertRequestEligibility(issue, 'REQUEST_ASSIGNMENT', true); }
    catch (error) { rejected = error instanceof HttpError; }
    if (!rejected) throw new Error('Ineligible auto-claim accepted');
  }
  assertRequestEligibility({ state: 'open', comments: 0, assignees: [] }, 'REQUEST_ASSIGNMENT', true);
  assertRequestEligibility({ state: 'open', comments: 3, assignees: [] }, 'REQUEST_ASSIGNMENT', false);
});
