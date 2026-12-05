import { useState, useMemo, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Search } from 'lucide-react';
import type { MissionControlContextType } from './MissionControlContext';
import { IssueCard, IssueCardSkeleton } from '../components/IssueCard';

export type SortOption = 'relevance' | 'recency' | 'competition';

export function DiscoveryPage() {
  const ctx = useOutletContext<MissionControlContextType>();
  const { signInWithGithub } = useAuth();
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectError, setReconnectError] = useState<string | null>(null);
  async function reconnect() {
    setReconnecting(true);
    setReconnectError(null);
    try {
      await signInWithGithub();
    } catch {
      setReconnectError('Could not open GitHub. Please try again.');
      setReconnecting(false);
    }
  }
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
  const [minScoreThreshold, setMinScoreThreshold] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 6;

  const filteredAndSortedIssues = useMemo(() => {
    let list = ctx.scoutedIssues;
    if (minScoreThreshold > 0) {
      list = list.filter((i) => (i.relevanceScore ?? 0) >= minScoreThreshold);
    }
    const cloned = [...list];
    if (sortBy === 'relevance') {
      return cloned.sort((a, b) => (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0));
    } else if (sortBy === 'recency') {
      return cloned.sort((a, b) => {
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });
    } else if (sortBy === 'competition') {
      return cloned.sort((a, b) => (a.commentsCount ?? 0) - (b.commentsCount ?? 0));
    }
    return cloned;
  }, [ctx.scoutedIssues, sortBy, minScoreThreshold]);

  // Reset page when filtering or sorting changes
  useEffect(() => {
    setCurrentPage(1);
  }, [sortBy, minScoreThreshold, ctx.scoutedIssues]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedIssues.length / PAGE_SIZE));
  const paginatedIssues = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredAndSortedIssues.slice(start, start + PAGE_SIZE);
  }, [filteredAndSortedIssues, currentPage]);

  return (
    <div className="flex flex-col gap-5 w-full">
      <div className="bg-white border border-zinc-200 rounded-xl px-4 py-3 shadow-sm flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <Search size={16} className="text-emerald-600" />
          <h2 className="text-sm font-semibold text-zinc-900 tracking-tight">Recommended issues</h2>
          {ctx.scoutedIssues.length > 0 && (
            <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {filteredAndSortedIssues.length} match
              {filteredAndSortedIssues.length === 1 ? '' : 'es'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {ctx.scoutedIssues.length > 0 && (
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-zinc-500 font-medium">Min Score:</span>
                <select
                  aria-label="Minimum match score"
                  data-testid="relevance-threshold-select"
                  value={minScoreThreshold}
                  onChange={(e) => setMinScoreThreshold(Number(e.target.value))}
                  className="bg-zinc-50 border border-zinc-200 px-2.5 py-1.5 text-xs font-mono rounded-lg text-zinc-700 hover:border-zinc-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                >
                  <option value={0}>All ({ctx.scoutedIssues.length})</option>
                  <option value={50}>≥ 50% Match</option>
                  <option value={70}>≥ 70% Match</option>
                  <option value={85}>≥ 85% High Match</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-zinc-500 font-medium">Sort:</span>
                <select
                  aria-label="Sort opportunities"
                  data-testid="discovery-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="bg-zinc-50 border border-zinc-200 px-2.5 py-1.5 text-xs font-mono rounded-lg text-zinc-700 hover:border-zinc-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                >
                  <option value="relevance">Highest Relevance</option>
                  <option value="recency">Most Recent</option>
                  <option value="competition">Lowest Competition</option>
                </select>
              </div>
            </div>
          )}
          <button
            onClick={ctx.handleDiscover}
            disabled={ctx.isDiscovering || ctx.discoveryNeedsReconnect}
            className="text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white px-4 py-1.5 rounded-lg shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
          >
            {ctx.isDiscovering ? 'Scanning...' : 'Scan Now'}
          </button>
        </div>
      </div>

      {ctx.discoveryError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl text-red-700 p-4 text-sm leading-6 shadow-xs"
        >
          {ctx.discoveryNeedsReconnect ? (
            <div className="space-y-3">
              <p>
                Your GitHub connection needs to be renewed. Your saved issues and profile are still
                here.
              </p>
              <button
                onClick={() => void reconnect()}
                disabled={reconnecting}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {reconnecting ? 'Opening GitHub…' : 'Reconnect GitHub'}
              </button>
              {reconnectError && <p>{reconnectError}</p>}
            </div>
          ) : (
            ctx.discoveryError
          )}
        </div>
      )}

      {ctx.isDiscovering ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <IssueCardSkeleton key={i} />
          ))}
        </div>
      ) : ctx.scoutedIssues.length === 0 && ctx.discoveryError ? null : ctx.scoutedIssues.length ===
        0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center flex flex-col items-center shadow-sm">
          <p className="text-zinc-500 text-sm mb-4">
            No issues discovered yet. Run a scan to find issues matched to your profile.
          </p>
          <button
            onClick={ctx.handleDiscover}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-5 rounded-lg shadow-xs transition-colors text-xs cursor-pointer"
          >
            Find matching issues
          </button>
        </div>
      ) : filteredAndSortedIssues.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center flex flex-col items-center shadow-sm">
          <p className="text-zinc-500 text-sm mb-4">
            No issues meet the ≥{minScoreThreshold}% match threshold ({ctx.scoutedIssues.length}{' '}
            candidates available).
          </p>
          <button
            onClick={() => setMinScoreThreshold(0)}
            className="text-xs font-medium border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 px-3.5 py-1.5 rounded-lg"
          >
            Reset Threshold to 0%
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedIssues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                onSave={ctx.handleSaveToPipeline}
                onClaim={ctx.handleClaimIssue}
                isClaiming={ctx.claimingIssueUrl === issue.url}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-zinc-200 text-xs font-mono flex-wrap gap-2">
              <span className="text-zinc-500">
                Showing {(currentPage - 1) * PAGE_SIZE + 1} -{' '}
                {Math.min(currentPage * PAGE_SIZE, filteredAndSortedIssues.length)} of{' '}
                {filteredAndSortedIssues.length} candidates
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="pagination-prev"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="border border-zinc-200 bg-white hover:bg-zinc-50 px-2.5 py-1 rounded disabled:opacity-40 disabled:hover:bg-white cursor-pointer disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="text-zinc-700 font-bold px-1">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  data-testid="pagination-next"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="border border-zinc-200 bg-white hover:bg-zinc-50 px-2.5 py-1 rounded disabled:opacity-40 disabled:hover:bg-white cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
