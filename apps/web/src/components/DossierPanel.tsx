import { useEffect, useRef } from 'react';
import { X, Loader2, ExternalLink, CheckCircle2 } from 'lucide-react';
import { useIssueRequest } from '../hooks/useIssueRequest';
import type { Task } from '../types';

interface DossierPanelProps {
  owner: string;
  repo: string;
  number: string;
  onClose: () => void;
  onUpdated?: () => Promise<void>;
  trackedIssue?: Task;
}

export function DossierPanel({
  owner,
  repo,
  number,
  onClose,
  onUpdated,
  trackedIssue,
}: DossierPanelProps) {
  const { issue, loading, loadError, retry, draft, setDraft, status, message, post } =
    useIssueRequest(owner, repo, number, onUpdated);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],textarea:not([disabled]),summary,[tabindex="0"]',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first) {
        event.preventDefault();
        panel.focus();
      } else if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    panel?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  const alreadyRequested =
    trackedIssue &&
    (['ENGAGED', 'ASSIGNED', 'REVIEW', 'COMPLETED'].includes(trackedIssue.state) ||
      ['confirmed', 'pending', 'uncertain'].includes(trackedIssue.comment_status || ''));
  const unavailable = issue?.state !== 'open' || issue?.isAssigned || alreadyRequested;
  const issueUrl = `https://github.com/${owner}/${repo}/issues/${number}`;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dossier-title"
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-zinc-200 bg-white shadow-xl outline-none sm:max-w-xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-100 p-5 sm:p-6">
          <div className="min-w-0">
            <p className="mb-2 break-all text-xs text-zinc-500">
              {owner}/{repo} · #{number}
            </p>
            <h2
              id="dossier-title"
              className="break-words text-xl font-semibold leading-snug tracking-tight text-zinc-900"
            >
              {issue?.title || 'Review your request'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dossier"
            className="shrink-0 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <X size={20} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {loading ? (
            <div role="status" className="flex items-center gap-3 py-10 text-sm text-zinc-500">
              <Loader2 size={18} className="animate-spin" />
              Loading issue…
            </div>
          ) : loadError ? (
            <div role="alert" className="space-y-4 rounded-xl bg-zinc-50 p-4 text-sm text-zinc-700">
              <p>We couldn't load this issue. Try again or read it on GitHub.</p>
              <div className="flex items-center gap-4">
                <button
                  onClick={retry}
                  className="rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white"
                >
                  Try again
                </button>
                <a
                  href={issueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 underline"
                >
                  Open on GitHub
                </a>
              </div>
            </div>
          ) : (
            issue && (
              <div className="space-y-6">
                <a
                  href={issueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline"
                >
                  Read the discussion on GitHub
                  <ExternalLink size={14} />
                </a>
                {status === 'posted' ? (
                  <section role="status" className="rounded-xl bg-emerald-50 p-5 text-emerald-900">
                    <CheckCircle2 size={22} className="mb-3 text-emerald-700" />
                    <h3 className="font-semibold">Comment Posted</h3>
                    <p className="mt-2 text-sm leading-relaxed">
                      Your request is on GitHub. Assignment is up to the maintainers.
                    </p>
                    {message && <p className="mt-3 text-sm">{message}</p>}
                    <button
                      onClick={onClose}
                      className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
                    >
                      Back to pipeline
                    </button>
                  </section>
                ) : unavailable ? (
                  <p className="rounded-xl bg-zinc-50 p-4 text-sm leading-relaxed text-zinc-600">
                    {alreadyRequested
                      ? 'This issue is already in your pipeline. Check GitHub or use its expanded row to follow your request.'
                      : 'This issue is closed or already assigned. Check the GitHub discussion for the latest status.'}
                  </p>
                ) : (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void post();
                    }}
                    className="space-y-3 border-t border-zinc-100 pt-6"
                  >
                    <label
                      htmlFor="request-comment"
                      className="block text-sm font-semibold text-zinc-900"
                    >
                      Your message
                    </label>
                    <p id="request-help" className="text-sm leading-relaxed text-zinc-500">
                      Introduce yourself and explain how you'd like to help.
                    </p>
                    <textarea
                      id="request-comment"
                      aria-label="Comment Draft Editor"
                      aria-describedby="request-help request-public"
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      disabled={status !== 'editing'}
                      maxLength={10000}
                      rows={5}
                      required
                      className="block w-full resize-y rounded-xl border border-zinc-300 bg-white p-3 text-sm leading-relaxed text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 disabled:bg-zinc-50"
                    />
                    {message && (
                      <p
                        role="alert"
                        className="rounded-lg bg-amber-50 p-3 text-sm leading-relaxed text-amber-900"
                      >
                        {message}
                      </p>
                    )}
                    <p id="request-public" className="text-xs leading-relaxed text-zinc-500">
                      This posts a public comment using your GitHub account.
                    </p>
                    <button
                      type="submit"
                      disabled={status !== 'editing' || !draft.trim() || draft.length > 10000}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {status === 'posting' && <Loader2 size={16} className="animate-spin" />}
                      {status === 'posting' ? 'Posting comment…' : 'Post comment on GitHub'}
                    </button>
                  </form>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </>
  );
}
