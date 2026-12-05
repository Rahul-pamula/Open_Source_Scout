import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowDownUp,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  GitPullRequest,
  Loader2,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { Task } from '../types';
import type { MissionControlContextType } from './MissionControlContext';
import {
  pipelineStage,
  pipelineStages,
  safeWebUrl,
  type PipelineStage,
} from '../utils/pipelineStage';
import { InterviewPreparation } from '../components/InterviewPreparation';
import { EditableInterviewNotesBlock } from '../components/EditableInterviewNotesBlock';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import { edgeError } from '../services/edgeError';

const button =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

function ContributionRow({ issue, ctx }: { issue: Task; ctx: MissionControlContextType }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [prUrl, setPrUrl] = useState(issue.pr_url || '');
  const stage = pipelineStage(issue);
  const config = pipelineStages[stage];
  const pending = busy || !!ctx.pendingIssues[issue.id];
  const issueUrl = safeWebUrl(issue.external_url || issue.github_issue_url);
  const uncertain = issue.comment_status === 'uncertain' || issue.comment_status === 'pending';
  const date = new Date(issue.updated_at || issue.created_at);
  const dateLabel = Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    const { data, error } = await supabase.functions.invoke('tracking', {
      headers: getGitHubTokenHeaders(),
      body: { action: 'reconcile', id: issue.id },
      signal: AbortSignal.timeout(45000),
    });
    if (error) throw new Error(await edgeError(error));
    setMessage(data?.message || 'Checked GitHub.');
    await ctx.fetchPipeline();
  }
  async function linkPR() {
    const { error } = await supabase.functions.invoke('tracking', {
      headers: getGitHubTokenHeaders(),
      body: { action: 'link_pr', id: issue.id, pr_url: prUrl.trim() },
      signal: AbortSignal.timeout(20000),
    });
    if (error) throw new Error(await edgeError(error));
    setMessage('Pull request linked and verified.');
    await ctx.fetchPipeline();
  }
  const move = (state: Parameters<typeof ctx.handleUpdateState>[1]) =>
    run(() => ctx.handleUpdateState(issue.id, state));
  return (
    <li className="border-b border-zinc-100 last:border-b-0">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={`details-${issue.id}`}
        className="group grid w-full grid-cols-[20px_minmax(0,1fr)] items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-emerald-600 sm:grid-cols-[20px_minmax(0,1fr)_140px_76px] sm:px-5"
      >
        {expanded ? (
          <ChevronDown size={15} className="text-zinc-400" />
        ) : (
          <ChevronRight size={15} className="text-zinc-400" />
        )}
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-zinc-900">
            {issue.title || 'Untitled issue'}
          </span>
          <span className="mt-1 block truncate text-xs text-zinc-500">
            {issue.repo_name}{' '}
            <span className="text-zinc-400">#{(issue.external_url || '').split('/').pop()}</span>
          </span>
        </span>
        <span
          className={`hidden w-fit items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium sm:inline-flex ${uncertain && stage === 'saved' ? 'bg-amber-50 text-amber-800' : config.color}`}
        >
          <Circle size={11} />
          {uncertain && stage === 'saved' ? 'Check request' : config.label}
        </span>
        <time
          dateTime={Number.isNaN(date.getTime()) ? undefined : date.toISOString()}
          className="hidden text-right text-xs text-zinc-500 sm:block"
        >
          {dateLabel}
        </time>
      </button>
      {expanded && (
        <div
          id={`details-${issue.id}`}
          className="border-t border-zinc-100 bg-zinc-50/60 px-5 py-5 sm:pl-13"
        >
          <h3 className="mb-3 text-base font-semibold leading-6 text-zinc-900">{issue.title}</h3>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span className={`rounded-md px-2 py-1 font-medium ${config.color}`}>
              {config.label}
            </span>
            <span>
              {issue.contribution_checklist?.state_source === 'github'
                ? 'Verified on GitHub'
                : stage === 'saved'
                  ? 'Saved in your shortlist'
                  : 'Progress tracked by you'}
            </span>
            {issue.comment_status === 'confirmed' && (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <Check size={12} /> Comment confirmed
              </span>
            )}
          </div>
          {stage === 'saved' && (
            <p className="mb-4 max-w-2xl text-sm leading-6 text-zinc-600">
              {uncertain
                ? 'The comment request has an uncertain outcome. Check GitHub to recover it safely before posting again.'
                : 'Read the conversation on GitHub, then review your message and send a request when you are ready.'}
            </p>
          )}
          {issue.description && (
            <p className="mb-4 line-clamp-4 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-zinc-600">
              {issue.description}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {issueUrl && (
              <a href={issueUrl} target="_blank" rel="noopener noreferrer" className={button}>
                GitHub issue <ArrowUpRight size={14} />
              </a>
            )}
            {safeWebUrl(issue.pr_url) && (
              <a
                href={safeWebUrl(issue.pr_url)}
                target="_blank"
                rel="noopener noreferrer"
                className={button}
              >
                <GitPullRequest size={14} /> Pull request <ArrowUpRight size={14} />
              </a>
            )}
            {stage === 'saved' && (
              <button className={button} onClick={() => issueUrl && ctx.openDossier(issueUrl)}>
                Review & request
              </button>
            )}
            {stage !== 'dropped' && (
              <button disabled={pending} className={button} onClick={() => void run(verify)}>
                <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
                Check GitHub
              </button>
            )}
            {stage === 'claimed' && (
              <button disabled={pending} className={button} onClick={() => void move('ASSIGNED')}>
                Mark assigned
              </button>
            )}
            {stage === 'assigned' && (
              <button disabled={pending} className={button} onClick={() => void move('REVIEW')}>
                Move to review
              </button>
            )}
            {stage === 'review' && (
              <>
                <button
                  disabled={pending}
                  className={button}
                  onClick={() => void move('COMPLETED')}
                >
                  Mark merged
                </button>
                <button disabled={pending} className={button} onClick={() => void move('ASSIGNED')}>
                  Back to assigned
                </button>
              </>
            )}
            {stage === 'merged' && (
              <button disabled={pending} className={button} onClick={() => void move('REVIEW')}>
                Back to review
              </button>
            )}
            {stage === 'dropped' ? (
              <button disabled={pending} className={button} onClick={() => void move('DISCOVERED')}>
                Restore to saved
              </button>
            ) : (
              <button
                disabled={pending}
                className={`${button} hover:text-red-700`}
                onClick={() => void move('REJECTED')}
              >
                Drop issue
              </button>
            )}
          </div>
          {(stage === 'assigned' || stage === 'review') && (
            <form
              className="mt-5 max-w-xl"
              onSubmit={(e) => {
                e.preventDefault();
                void run(linkPR);
              }}
            >
              <label
                htmlFor={`pr-${issue.id}`}
                className="mb-2 block text-xs font-medium text-zinc-700"
              >
                Link your pull request
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id={`pr-${issue.id}`}
                  type="url"
                  required
                  value={prUrl}
                  onChange={(e) => setPrUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo/pull/123"
                  className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
                />
                <button disabled={pending || !prUrl.trim()} className={button}>
                  Save PR
                </button>
              </div>
            </form>
          )}
          {stage === 'merged' && (
            <div className="mt-5 max-w-xl">
              <InterviewPreparation issue={issue} />
              <p className="mb-2 text-xs font-medium text-zinc-700">Contribution notes</p>
              <EditableInterviewNotesBlock
                initialUrl={issue.interview_notes_url}
                onSave={(url) => ctx.handleUpdateNotesUrl(issue.id, url)}
                isPending={pending}
              />
            </div>
          )}
          {message && (
            <p role="status" className="mt-3 text-sm text-zinc-700">
              {message}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export function ContributionPage({ stage }: { stage: PipelineStage }) {
  const ctx = useOutletContext<MissionControlContextType>();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('updated');
  const [group, setGroup] = useState('status');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const config = pipelineStages[stage];
  const all = ctx.trackedIssues.filter((issue) => pipelineStage(issue) === stage);
  const visible = useMemo(
    () =>
      all
        .filter((issue) =>
          `${issue.title} ${issue.repo_name}`.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .sort((a, b) =>
          sort === 'title'
            ? a.title.localeCompare(b.title)
            : (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0),
        ),
    [all, query, sort],
  );
  const groups = new Map<string, Task[]>();
  for (const issue of visible) {
    const key = group === 'repo' ? issue.repo_name || 'Other repositories' : config.label;
    groups.set(key, [...(groups.get(key) || []), issue]);
  }
  async function addIssue(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { error: saveError } = await supabase.functions.invoke('tracking', {
        headers: getGitHubTokenHeaders(),
        body: { action: 'fetch_and_save', github_url: externalUrl.trim() },
        signal: AbortSignal.timeout(20000),
      });
      if (saveError) throw new Error(await edgeError(saveError));
      await ctx.fetchPipeline();
      setAdding(false);
      setExternalUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this issue.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="mt-3 space-y-5" aria-label={`${config.label} contributions`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900">
            {config.label}{' '}
            <span className="ml-1 text-sm font-normal text-zinc-400">{all.length}</span>
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-500">{config.description}</p>
        </div>
        {stage === 'saved' && (
          <button onClick={() => setAdding(!adding)} aria-expanded={adding} className={button}>
            <Plus size={14} />
            Add issue
          </button>
        )}
      </div>
      {adding && (
        <form onSubmit={addIssue} className="rounded-xl border border-zinc-200 bg-white p-4">
          <label htmlFor="external-issue" className="mb-2 block text-sm font-medium">
            GitHub issue URL
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="external-issue"
              type="url"
              required
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/issues/123"
              className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm"
            />
            <button disabled={saving} className={button}>
              {saving ? 'Saving…' : 'Save issue'}
            </button>
          </div>
          <p className="mt-2 text-xs text-zinc-500">Adds to Saved. No comment will be posted.</p>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </form>
      )}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center gap-3 border-b border-zinc-100 p-4">
          <label className="flex items-center gap-2 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-600">
            Group by
            <select
              aria-label="Group contributions"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="bg-transparent font-medium text-zinc-800"
            >
              <option value="status">Status</option>
              <option value="repo">Repository</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-500">
            <ArrowDownUp size={14} />
            <select
              aria-label="Sort contributions"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-transparent"
            >
              <option value="updated">Recently updated</option>
              <option value="title">Title A–Z</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 sm:ml-auto sm:max-w-xs">
            <Search size={15} className="shrink-0 text-zinc-400" />
            <input
              aria-label="Search contributions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or repository…"
              className="w-full min-w-0 bg-transparent text-sm outline-none"
            />
          </label>
        </div>
        {ctx.trackingError ? (
          <div role="alert" className="p-8 text-center text-sm">
            <p>{ctx.trackingError}</p>
            <button className={`${button} mt-3`} onClick={() => void ctx.fetchPipeline()}>
              Try again
            </button>
          </div>
        ) : ctx.isTrackingLoading ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 p-12 text-sm text-zinc-500"
          >
            <Loader2 size={16} className="animate-spin" />
            Loading contributions…
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <Bookmark size={24} className="mb-4 text-zinc-300" />
            <h3 className="text-sm font-medium text-zinc-800">
              {query ? 'No matching contributions' : `No ${config.label.toLowerCase()} issues yet`}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-zinc-500">
              {query
                ? 'Try a different title or repository name.'
                : stage === 'saved'
                  ? 'Save an interesting issue from Discovery or add a GitHub link.'
                  : 'Issues appear here as you move through your contribution workflow.'}
            </p>
            {query ? (
              <button className={`${button} mt-5`} onClick={() => setQuery('')}>
                Clear search
              </button>
            ) : (
              <Link className={`${button} mt-5`} to="/app/discovery">
                Explore Discovery <ArrowUpRight size={14} />
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1fr)_140px_76px] gap-3 px-5 py-3 pl-13 text-xs text-zinc-400 sm:grid">
              <span>Issue</span>
              <span>Status</span>
              <span className="text-right">Updated</span>
            </div>
            {Array.from(groups, ([name, issues]) => (
              <section key={name} aria-label={name}>
                <button
                  onClick={() => setCollapsed((prev) => ({ ...prev, [name]: !prev[name] }))}
                  aria-expanded={!collapsed[name]}
                  className="flex w-full items-center gap-2 border-y border-zinc-100 bg-zinc-50/70 px-5 py-2.5 text-left text-xs font-semibold text-zinc-600"
                >
                  {collapsed[name] ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  <span className={`rounded px-2 py-1 ${config.color}`}>{name}</span>
                  <span className="ml-1 font-normal text-zinc-400">{issues.length}</span>
                </button>
                {!collapsed[name] && (
                  <ul>
                    {issues.map((issue) => (
                      <ContributionRow key={issue.id} issue={issue} ctx={ctx} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
            <div className="border-t border-zinc-100 px-5 py-3 text-xs text-zinc-400">
              {visible.length} {visible.length === 1 ? 'issue' : 'issues'}
              {query ? ` of ${all.length}` : ''} · Select a row for details and actions
            </div>
          </>
        )}
      </div>
    </section>
  );
}
