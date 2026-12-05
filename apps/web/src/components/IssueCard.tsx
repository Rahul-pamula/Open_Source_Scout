import { useState } from 'react';
import { ExternalLink, Bookmark, Info } from 'lucide-react';
import type { ScoutedIssue } from '../types';

interface IssueCardProps {
  issue: ScoutedIssue;
  onSave?: (id: string) => void;
  onClaim?: (url: string) => void;
  isClaiming?: boolean;
  claimLabel?: string;
}

export function IssueCard({
  issue,
  onSave,
  onClaim,
  isClaiming,
  claimLabel = '🙌 Claim This Issue',
}: IssueCardProps) {
  const { evaluation } = issue;
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Determine score color
  let scoreColor = 'text-zinc-400';
  let scoreLabel =
    issue.relevanceScore !== undefined
      ? issue.relevanceScore >= 80
        ? 'HIGH MATCH'
        : issue.relevanceScore >= 50
          ? 'POTENTIAL MATCH'
          : 'EXPLORE'
      : 'NOT SCORED';

  if (evaluation) {
    if (evaluation.matchScore >= 80) {
      scoreColor = 'text-emerald-500';
      scoreLabel = 'GOOD MATCH';
    } else if (evaluation.matchScore >= 50) {
      scoreColor = 'text-yellow-500';
      scoreLabel = 'OKAY MATCH';
    } else {
      scoreColor = 'text-red-400';
      scoreLabel = 'POOR MATCH';
    }
  }

  // 100-Point Mathematical Relevance Score Tier
  const relevance = issue.relevanceScore;
  const breakdown = issue.relevanceBreakdown;
  let relevanceBadgeStyle = 'text-zinc-600 bg-zinc-100 border-zinc-200';
  if (relevance !== undefined) {
    if (relevance >= 80) {
      relevanceBadgeStyle = 'text-emerald-700 bg-emerald-50 border-emerald-200';
    } else if (relevance >= 50) {
      relevanceBadgeStyle = 'text-amber-700 bg-amber-50 border-amber-200';
    } else {
      relevanceBadgeStyle = 'text-zinc-600 bg-zinc-100 border-zinc-200';
    }
  }

  // Contestation Badge Status
  const commentsCount = issue.commentsCount ?? 0;
  const contestation = issue.contestation;
  let contestationBadge = {
    label:
      commentsCount === 0
        ? '🟢 Fresh (0 comments)'
        : `🟡 ${commentsCount} comment${commentsCount === 1 ? '' : 's'}`,
    style:
      commentsCount === 0
        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
        : commentsCount <= 2
          ? 'text-amber-700 bg-amber-50 border-amber-200'
          : 'text-red-700 bg-red-50 border-red-200',
    title:
      contestation?.reason ||
      (commentsCount === 0 ? 'Fresh uncontested issue' : `${commentsCount} comments`),
  };

  if (contestation?.isContested) {
    contestationBadge = {
      label: '🔴 Contested / Claimed',
      style: 'text-red-700 bg-red-50 border-red-200',
      title: contestation.reason,
    };
  }

  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col transition-all hover:shadow-md hover:border-zinc-300 shadow-sm h-full">
      {/* Header: Match Score & Intent */}
      <div className="flex justify-between items-start mb-3 pb-3 border-b border-zinc-100">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`font-mono text-[10px] font-bold tracking-widest ${scoreColor}`}>
              {scoreLabel}
            </span>
            <span
              data-testid="contestation-badge"
              className={`inline-flex items-center font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${contestationBadge.style}`}
              title={contestationBadge.title}
            >
              {contestationBadge.label}
            </span>
            {relevance !== undefined && (
              <div className="relative inline-block">
                <button
                  type="button"
                  data-testid="relevance-score-badge"
                  onClick={() => setShowBreakdown((prev) => !prev)}
                  onMouseEnter={() => setShowBreakdown(true)}
                  onMouseLeave={() => setShowBreakdown(false)}
                  className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all cursor-pointer ${relevanceBadgeStyle}`}
                  title="Click to view mathematical relevance breakdown"
                >
                  <span>⚡</span>
                  <span>{relevance}% Match</span>
                  <Info size={10} className="ml-0.5 opacity-70" />
                </button>

                {showBreakdown && breakdown && (
                  <div
                    data-testid="relevance-breakdown-popover"
                    className="absolute left-0 top-full mt-1.5 z-50 w-56 bg-zinc-900 text-zinc-100 rounded-lg shadow-xl border border-zinc-700 p-2.5 text-xs font-mono"
                  >
                    <div className="flex justify-between items-center pb-1.5 mb-1.5 border-b border-zinc-800 text-[11px] font-bold text-emerald-400">
                      <span>100-PT RELEVANCE</span>
                      <span>{breakdown.total}/100</span>
                    </div>
                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between text-zinc-300">
                        <span>Language Alignment</span>
                        <span className="font-semibold text-zinc-100">
                          {breakdown.langScore}/35
                        </span>
                      </div>
                      <div className="flex justify-between text-zinc-300">
                        <span>Tech & Topics</span>
                        <span className="font-semibold text-zinc-100">
                          {breakdown.techScore}/25
                        </span>
                      </div>
                      <div className="flex justify-between text-zinc-300">
                        <span>Fresh Activity</span>
                        <span className="font-semibold text-zinc-100">
                          {breakdown.recencyScore}/15
                        </span>
                      </div>
                      <div className="flex justify-between text-zinc-300">
                        <span>Open Opportunity</span>
                        <span className="font-semibold text-zinc-100">
                          {breakdown.competitionScore}/15
                        </span>
                      </div>
                      <div className="flex justify-between text-zinc-300">
                        <span>Difficulty Match</span>
                        <span className="font-semibold text-zinc-100">
                          {breakdown.difficultyScore}/10
                        </span>
                      </div>
                      {breakdown.penalties > 0 && (
                        <div className="flex justify-between text-red-400 pt-1 border-t border-zinc-800">
                          <span>Penalties</span>
                          <span className="font-semibold">-{breakdown.penalties}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          {evaluation && (
            <span className="text-zinc-500 text-xs mt-0.5 leading-tight">{evaluation.intent}</span>
          )}
        </div>

        {evaluation ? (
          <div className={`text-xl font-bold font-mono ${scoreColor}`}>
            {evaluation.matchScore}%
          </div>
        ) : relevance !== undefined ? (
          <div className="text-lg font-bold font-mono text-zinc-700">{relevance}%</div>
        ) : null}
      </div>

      {/* Title & Repo */}
      <div className="mb-3">
        <h3 className="text-base font-semibold text-zinc-900 leading-snug mb-1.5">{issue.title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={issue.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-500 font-mono text-xs hover:text-emerald-600 transition-colors inline-flex min-w-0 break-all items-center"
          >
            {issue.repoName}
            <ExternalLink size={11} className="ml-1" />
          </a>
          {typeof issue.repoStars === 'number' && issue.repoStars > 0 && (
            <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              ★{' '}
              {issue.repoStars >= 1000
                ? `${(issue.repoStars / 1000).toFixed(1)}k`
                : issue.repoStars}
            </span>
          )}
          {issue.language && (
            <span className="font-mono text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200">
              {issue.language}
            </span>
          )}
        </div>
      </div>

      {/* Labels */}
      {issue.labels.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {issue.labels.slice(0, 5).map((label) => (
            <span
              key={label}
              className="bg-zinc-50 text-zinc-600 font-mono text-[10px] px-2 py-0.5 rounded-md border border-zinc-200"
            >
              {label}
            </span>
          ))}
          {issue.labels.length > 5 && (
            <span className="text-zinc-400 font-mono text-[10px] px-1.5 py-0.5">
              +{issue.labels.length - 5}
            </span>
          )}
        </div>
      )}

      {/* AI Explanation */}
      {evaluation && (
        <div className="bg-zinc-50 p-3 rounded-lg border border-zinc-200/70 mb-4 relative group">
          <div className="text-[10px] font-bold text-emerald-600 tracking-wider mb-1">
            GITPICK ANALYSIS
          </div>
          <p className="text-zinc-700 text-xs leading-relaxed">{evaluation.explanation}</p>
        </div>
      )}

      {/* Footer Actions */}
      <div className="mt-auto flex flex-wrap gap-2 items-center justify-between pt-3 border-t border-zinc-100">
        <div className="flex gap-2">
          <a
            href={issue.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-zinc-900 hover:bg-zinc-800 text-white font-semibold py-1.5 px-3.5 rounded-lg shadow-xs transition-colors text-xs flex items-center"
          >
            View Issue <ExternalLink size={12} className="ml-1.5" />
          </a>

          {onClaim && (
            <button
              onClick={() => onClaim(issue.url)}
              disabled={isClaiming}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-1.5 px-3.5 rounded-lg shadow-xs transition-colors text-xs flex items-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isClaiming ? 'Claiming...' : claimLabel}
            </button>
          )}
        </div>

        {onSave && (
          <button
            onClick={() => onSave(issue.id)}
            className="text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          >
            <Bookmark size={14} /> Save
          </button>
        )}
      </div>
    </div>
  );
}

export function IssueCardSkeleton() {
  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col h-full animate-pulse shadow-sm">
      <div className="flex justify-between items-start mb-3 pb-3 border-b border-zinc-100">
        <div className="flex flex-col gap-2 w-1/3">
          <div className="h-2 bg-zinc-200 w-24"></div>
          <div className="h-2 bg-zinc-100 w-32"></div>
        </div>
        <div className="h-5 bg-zinc-200 w-10"></div>
      </div>

      <div className="mb-4 space-y-2">
        <div className="h-4 bg-zinc-200 w-3/4"></div>
        <div className="h-4 bg-zinc-200 w-1/2"></div>
        <div className="h-2 bg-zinc-100 w-1/3 mt-2"></div>
      </div>

      <div className="flex gap-2 mb-4">
        <div className="h-4 bg-zinc-100 w-16"></div>
        <div className="h-4 bg-zinc-100 w-20"></div>
        <div className="h-4 bg-zinc-100 w-14"></div>
      </div>

      <div className="bg-zinc-50 p-3 border border-zinc-100 mb-4 h-16"></div>

      <div className="mt-auto flex flex-wrap gap-2 items-center justify-between pt-3">
        <div className="flex gap-2">
          <div className="h-8 bg-zinc-200 w-24"></div>
          <div className="h-8 bg-zinc-200 w-28"></div>
        </div>
        <div className="h-6 bg-zinc-100 w-16"></div>
      </div>
    </div>
  );
}
