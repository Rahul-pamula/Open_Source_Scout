import { useRef, useState } from 'react';
import { ActionDialog } from './ActionDialog';
import { autoClaimCandidates } from '../utils/autoClaim';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import { edgeError } from '../services/edgeError';
import type { ScoutedIssue, Task } from '../types';

export function AutoClaimDialog({
  issues,
  tracked,
  defaultDraft,
  onClose,
  onUpdated,
  onDiscover,
}: {
  issues: ScoutedIssue[];
  tracked: Task[];
  defaultDraft?: string;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onDiscover: () => void;
}) {
  const [candidates] = useState(() => autoClaimCandidates(issues, tracked));
  const [selected, setSelected] = useState(() => candidates.map((issue) => issue.url));
  const [draft, setDraft] = useState(
    defaultDraft?.trim() ||
      "Hi, I'm interested in working on this issue. Could you assign it to me?",
  );
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [results, setResults] = useState<{ title: string; message: string }[]>([]);
  const [notice, setNotice] = useState('');
  const running = useRef(false);
  const stop = useRef(false);

  async function post(event: React.FormEvent) {
    event.preventDefault();
    if (running.current || finished || !selected.length || !draft.trim() || draft.length > 10000)
      return;
    running.current = true;
    stop.current = false;
    setBusy(true);
    for (const issue of candidates.filter((candidate) => selected.includes(candidate.url))) {
      if (stop.current) break;
      try {
        const [, owner, repo, , number] = new URL(issue.url).pathname.split('/');
        const { data, error } = await supabase.functions.invoke('engage', {
          headers: getGitHubTokenHeaders(),
          body: {
            owner,
            repo,
            number,
            draft: draft.trim(),
            intent: 'REQUEST_ASSIGNMENT',
            require_uncontested: true,
          },
          signal: AbortSignal.timeout(30000),
        });
        if (error) throw new Error(await edgeError(error));
        if (!data?.data) throw new Error('The response could not be confirmed.');
        setResults((previous) => [
          ...previous,
          {
            title: issue.title,
            message: data.data.trackingPending
              ? 'Comment posted. Check GitHub to finish syncing.'
              : 'Comment posted. Waiting for the maintainer.',
          },
        ]);
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Request failed.';
        const uncertain = /timeout|timed out|fetch|network|could not be confirmed|abort/i.test(
          detail,
        );
        setResults((previous) => [
          ...previous,
          {
            title: issue.title,
            message: uncertain ? 'Outcome uncertain. Check GitHub before trying again.' : detail,
          },
        ]);
        setNotice('Stopped here. Remaining requests were not sent.');
        break;
      }
    }
    if (stop.current)
      setNotice('Stopped after the current request. Remaining requests were not sent.');
    try {
      await onUpdated();
    } catch {
      setNotice('Check GitHub for the latest status. The pipeline could not refresh.');
    }
    running.current = false;
    setBusy(false);
    setFinished(true);
  }

  return (
    <ActionDialog title="Auto-claim" busy={busy} onClose={onClose}>
      <p className="mb-4 text-sm leading-6 text-zinc-600">
        Request up to three fresh matches, one per repository. Review the issues and your message
        first. Maintainers decide assignment.
      </p>
      {candidates.length === 0 ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600">
            No eligible matches yet. Scan Discovery for open, unassigned issues with no comments.
            Issues already in your pipeline are excluded.
          </p>
          <button
            type="button"
            onClick={onDiscover}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
          >
            Go to Discovery
          </button>
        </div>
      ) : (
        <form onSubmit={(event) => void post(event)} className="space-y-4">
          <fieldset disabled={busy || finished} className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Selected issues</legend>
            {candidates.map((issue) => (
              <div
                key={issue.url}
                className="flex items-start gap-3 rounded-lg border border-zinc-200 p-3"
              >
                <input
                  type="checkbox"
                  aria-label={`Select ${issue.title}`}
                  checked={selected.includes(issue.url)}
                  onChange={(event) =>
                    setSelected((previous) =>
                      event.target.checked
                        ? [...previous, issue.url]
                        : previous.filter((url) => url !== issue.url),
                    )
                  }
                  className="mt-1 accent-emerald-700"
                />
                <a
                  href={issue.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 text-sm font-medium text-zinc-800 hover:text-emerald-700 hover:underline"
                >
                  {issue.title}
                  <span className="mt-1 block break-all text-xs font-normal text-zinc-500">
                    {issue.repoName}
                  </span>
                </a>
              </div>
            ))}
          </fieldset>
          <label htmlFor="auto-claim-message" className="block text-sm font-medium">
            Your message
          </label>
          <textarea
            id="auto-claim-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={busy || finished}
            required
            maxLength={10000}
            rows={4}
            className="w-full rounded-lg border border-zinc-300 p-3 text-sm leading-6 focus:outline-emerald-600 disabled:bg-zinc-50"
          />
          <p className="text-xs leading-5 text-zinc-500">
            Posts this public comment from your GitHub account on each selected issue. No AI is
            used. Issues are checked again before posting.
          </p>
          {results.length > 0 && (
            <ul aria-live="polite" className="space-y-2 rounded-lg bg-zinc-50 p-3 text-sm">
              {results.map((result, index) => (
                <li key={index}>
                  <span className="font-medium">{result.title}: </span>
                  {result.message}
                </li>
              ))}
            </ul>
          )}
          {notice && (
            <p role="status" className="text-sm text-amber-800">
              {notice}
            </p>
          )}
          {finished ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg bg-zinc-900 p-2.5 text-sm font-medium text-white"
            >
              Back to pipeline
            </button>
          ) : (
            <button
              type="submit"
              disabled={busy || !selected.length || !draft.trim()}
              className="w-full rounded-lg bg-emerald-700 p-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy
                ? 'Posting requests…'
                : `Post ${selected.length} ${selected.length === 1 ? 'request' : 'requests'} on GitHub`}
            </button>
          )}
          {busy && (
            <button
              type="button"
              onClick={() => {
                stop.current = true;
                setNotice('Stopping after the current request…');
              }}
              className="w-full rounded-lg border border-zinc-200 p-2 text-sm"
            >
              Stop after current request
            </button>
          )}
        </form>
      )}
    </ActionDialog>
  );
}
