import { edgeError } from '../services/edgeError';
import { useState, useEffect, useRef } from 'react';
import {
  X,
  Loader2,
  ExternalLink,
  Copy,
  Check,
  CheckCircle,
  Calculator,
  ChevronDown,
  ChevronUp,
  Shield,
} from 'lucide-react';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { NormalizedIssue, EvaluationResult } from '../types';
import type { RelevanceScoreBreakdown, IssueScoringTarget } from '../types/relevance';
import { calculateRelevanceScore } from '../utils/relevanceScorer';
import { generateInterviewDefense } from '../utils/interviewDefenseGenerator';

interface DossierPanelProps {
  owner: string;
  repo: string;
  number: string;
  onClose: () => void;
  onUpdated?: () => Promise<void>;
}

type DraftState =
  | 'IDLE'
  | 'GENERATING'
  | 'READY'
  | 'EDITING'
  | 'REGENERATING'
  | 'ERROR'
  | 'REVIEWING_POST'
  | 'POSTING'
  | 'POSTED'
  | 'POST_ERROR';

export function DossierPanel({ owner, repo, number, onClose, onUpdated }: DossierPanelProps) {
  const { user, session, userProfile } = useAuth();

  const [issue, setIssue] = useState<NormalizedIssue | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [relevanceBreakdown, setRelevanceBreakdown] = useState<RelevanceScoreBreakdown | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadingStep, setLoadingStep] = useState('Fetching GitHub facts...');
  const [githubError, setGithubError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [defenseCopied, setDefenseCopied] = useState(false);
  const [showScoreBreakdown, setShowScoreBreakdown] = useState(false);

  // Engagement State
  const [draftState, setDraftState] = useState<DraftState>('IDLE');
  const [draftText, setDraftText] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);

  // Sync State
  const [trackedIssue, setTask] = useState<any | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);

  // Keep keyboard focus inside the modal and return it to the trigger on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex="0"]',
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
  }, [onClose]);

  useEffect(() => {
    let mounted = true;

    const loadDossier = async () => {
      try {
        setIsLoading(true);
        setGithubError(null);
        setAiError(null);
        setTask(null);
        const preferredDraft = userProfile?.custom_comment_enabled
          ? userProfile.custom_comment_text?.trim()
          : '';
        setDraftText(preferredDraft || '');
        setDraftState(preferredDraft ? 'READY' : 'IDLE');

        // 1. Fetch GitHub Facts
        setLoadingStep('Fetching GitHub facts...');
        const { data: issueResData, error: issueError } = await supabase.functions.invoke(
          'dossier',
          {
            headers: getGitHubTokenHeaders(),
            body: { action: 'get_issue', owner, repo, number },
          },
        );

        if (issueError) throw new Error('Failed to fetch issue from GitHub');

        const fetchedIssue = issueResData.data;
        if (mounted) setIssue(fetchedIssue);
        if (mounted) setIsLoading(false);

        // Calculate 100-point mathematical relevance breakdown
        let breakdown: RelevanceScoreBreakdown | null = null;
        if (fetchedIssue) {
          const scoringTarget: IssueScoringTarget = {
            title: fetchedIssue.title,
            body: fetchedIssue.body,
            labels: fetchedIssue.labels,
            language: fetchedIssue.language,
            repository_topics: fetchedIssue.repositoryTopics,
            updated_at: fetchedIssue.updatedAt || fetchedIssue.createdAt,
            created_at: fetchedIssue.createdAt,
            comments: fetchedIssue.commentsCount,
          };
          breakdown = calculateRelevanceScore(scoringTarget, userProfile);
          if (mounted) setRelevanceBreakdown(breakdown);
        }

        // Fetch Tracked Issue from database
        const { data: trackingData } = await supabase.functions.invoke('tracking', {
          body: { action: 'list' },
        });
        if (mounted && trackingData?.data) {
          const matched = trackingData.data.find((i: any) =>
            (i.external_url || i.github_issue_url || '').endsWith(
              `${owner}/${repo}/issues/${number}`,
            ),
          );
          if (matched) {
            setTask(matched);
          }
        }

        // 2. Fetch AI Analysis (Independent of GitHub success so it doesn't break facts)
        setLoadingStep('Running Scout AI analysis...');

        const profileStr = userProfile?.bio || 'I am a developer looking for issues.';

        const { data: evalResData, error: evalError } = await supabase.functions.invoke(
          'evaluate',
          {
            body: {
              issue: fetchedIssue,
              profile: profileStr,
              relevanceBreakdown: breakdown,
            },
          },
        );

        if (evalError) {
          if (mounted) setAiError(evalError.message || 'Scout analysis failed.');
        } else if (evalResData?.data) {
          if (mounted) setEvaluation(evalResData.data);
        } else {
          if (mounted) setAiError('No analysis returned from Scout.');
        }
      } catch (err: any) {
        if (mounted) setGithubError(err.message || 'Failed to load issue facts.');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    if (owner && repo && number) {
      loadDossier();
    }

    return () => {
      mounted = false;
    };
  }, [owner, repo, number, user, userProfile]);

  const handleCopy = async () => {
    if (issue?.body) {
      await navigator.clipboard.writeText(issue.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const CLAIM_TEMPLATES = [
    {
      id: 'template_1',
      label: 'Request Assignment',
      text: "Hi, is this issue still open? If no one is working on it, I'd love to take it up! Please assign it to me.",
    },
    {
      id: 'template_2',
      label: 'Express Interest',
      text: "Hi, I'm interested in working on this issue. Could you assign it to me?",
    },
  ];

  const handleSelectTemplate = (templateId: string) => {
    const template = CLAIM_TEMPLATES.find((t) => t.id === templateId);
    if (template) {
      setDraftText(template.text);
      setDraftState('READY');
      setDraftError(null);
    }
  };

  const handleGenerateAIDraft = async () => {
    setDraftState('GENERATING');
    setDraftError(null);
    try {
      // 1. Fetch user bio
      let profileStr = 'I am a developer looking for issues.';
      if (user) {
        const { data: profileData } = await supabase
          .from('users')
          .select('bio')
          .eq('id', user.id)
          .maybeSingle();
        if (profileData?.bio) profileStr = profileData.bio;
      }

      // 2. Fetch comments for context
      let comments = [];
      try {
        const { data: commentsRes } = await supabase.functions.invoke('dossier', {
          body: { action: 'get_comments', owner, repo, number },
        });
        if (commentsRes?.data) {
          comments = commentsRes.data;
        }
      } catch (e) {
        console.warn('Failed to fetch comments for draft generation', e);
      }

      // 3. Generate Draft
      const { data: draftRes, error: draftError } = await supabase.functions.invoke('dossier', {
        body: {
          action: 'generate_draft',
          issue,
          comments,
          profile: profileStr,
          intent: 'REQUEST_ASSIGNMENT',
        },
      });

      if (draftError) throw new Error(draftError.message || 'Failed to generate AI draft.');
      if (!draftRes?.data?.draft) throw new Error('No draft returned from AI.');

      setDraftText(draftRes.data.draft);
      setDraftState('READY');
    } catch (err: any) {
      setDraftError(err.message || 'Failed to generate AI draft.');
      setDraftState('ERROR');
    }
  };

  const handlePostComment = async () => {
    if (!draftText.trim()) {
      setDraftError('Comment cannot be empty.');
      setDraftState('POST_ERROR');
      return;
    }

    setDraftState('POSTING');
    setDraftError(null);

    try {
      const { data: postData, error: postError } = await supabase.functions.invoke('engage', {
        headers: getGitHubTokenHeaders(session),
        body: {
          owner,
          repo,
          number,
          draft: draftText,
          intent: 'REQUEST_ASSIGNMENT',
        },
      });

      if (postError) {
        throw new Error(await edgeError(postError));
      }

      if (postData?.data?.trackingPending)
        setDraftError('Comment posted. Use Check GitHub in Saved to finish syncing the request.');
      await onUpdated?.();
      setDraftState('POSTED');
    } catch (err: any) {
      if (err.message.includes('timeout') || err.message.includes('fetch failed')) {
        setDraftError(
          'The request timed out. The comment may already have been posted. Check GitHub before retrying.',
        );
      } else {
        setDraftError(err.message || 'Failed to post comment.');
      }
      setDraftState('POST_ERROR');
      await onUpdated?.();
    }
  };

  return (
    <>
      {/* Backdrop (mobile only, visible on small screens to obscure main content) */}
      <div
        className="fixed inset-0 bg-black/20 z-40 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Side Panel */}
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dossier-title"
        className="fixed inset-y-0 right-0 z-50 w-full lg:w-[600px] xl:w-[800px] bg-white shadow-2xl flex flex-col border-l border-zinc-200 outline-none transform transition-transform duration-300 ease-in-out"
      >
        {/* Header (Fixed) */}
        <div className="shrink-0 border-b border-zinc-200 p-4 md:p-6 bg-zinc-50 flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-2 font-mono text-xs text-zinc-500">
              <span className="truncate">
                {owner}/{repo}
              </span>
              <span>#{number}</span>
            </div>
            <h2
              id="dossier-title"
              className="text-xl md:text-2xl font-semibold tracking-tight text-zinc-900 leading-tight truncate"
            >
              {issue?.title || 'Loading...'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 p-2 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-200 transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-900"
            aria-label="Close dossier"
          >
            <X size={24} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {isLoading && !issue ? (
            <div className="flex flex-col items-center justify-center h-full text-zinc-400">
              <Loader2 className="animate-spin mb-4" size={32} />
              <p className="font-mono text-sm animate-pulse">{loadingStep}</p>
            </div>
          ) : githubError ? (
            <div className="bg-red-50 border border-red-200 text-red-600 p-4 font-mono text-sm">
              [ERROR] {githubError}
            </div>
          ) : issue ? (
            <div className="flex flex-col gap-8 pb-12">
              {/* AI ANALYSIS SECTION */}
              <section aria-labelledby="ai-analysis-heading">
                <div className="flex items-center gap-2 mb-4">
                  <h3
                    id="ai-analysis-heading"
                    className="text-xs font-semibold tracking-widest uppercase text-emerald-600"
                  >
                    SCOUT AI ANALYSIS
                  </h3>
                </div>

                {isLoading ? (
                  <div className="bg-emerald-50/50 border border-emerald-100 p-6 flex flex-col items-center justify-center min-h-[160px] text-emerald-600/60">
                    <Loader2 className="animate-spin mb-3" size={24} />
                    <span className="font-mono text-xs">Analyzing issue alignment...</span>
                  </div>
                ) : aiError ? (
                  <div className="bg-zinc-50 border border-zinc-200 p-4 text-zinc-500 font-mono text-sm">
                    {aiError}
                  </div>
                ) : evaluation ? (
                  <div className="bg-white rounded-lg border border-zinc-900 p-5 flex flex-col gap-5">
                    {/* Match Score & Intent */}
                    <div className="flex justify-between items-end border-b border-zinc-100 pb-4">
                      <div>
                        <span className="block font-mono text-[10px] tracking-widest text-zinc-400 mb-1">
                          ALIGNMENT
                        </span>
                        <span className="text-sm font-semibold text-zinc-900">
                          {evaluation.intent}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block font-mono text-[10px] tracking-widest text-zinc-400 mb-1">
                          MATCH SCORE
                        </span>
                        <span
                          className={`text-3xl font-semibold font-mono leading-none ${
                            evaluation.matchScore >= 80
                              ? 'text-emerald-500'
                              : evaluation.matchScore >= 50
                                ? 'text-yellow-500'
                                : 'text-red-400'
                          }`}
                        >
                          {evaluation.matchScore}%
                        </span>
                        {relevanceBreakdown && (
                          <span
                            className="block font-mono text-[10px] text-zinc-400 mt-1"
                            title="Algorithmic 100-point relevance engine score"
                          >
                            Engine: {relevanceBreakdown.total}/100
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="block font-mono text-[10px] tracking-widest text-zinc-400 mb-1">
                          DIFFICULTY
                        </span>
                        <span className="text-sm font-semibold text-zinc-900 capitalize">
                          {evaluation.difficulty?.toLowerCase() || 'Unknown'}
                        </span>
                      </div>
                      <div>
                        <span className="block font-mono text-[10px] tracking-widest text-zinc-400 mb-1">
                          EFFORT
                        </span>
                        <span className="text-sm font-semibold text-zinc-900">
                          {evaluation.estimatedEffort || 'Unknown'}
                        </span>
                      </div>
                    </div>

                    {/* Explanation */}
                    <div className="pt-2 border-t border-zinc-100">
                      <span className="block font-mono text-[10px] tracking-widest text-zinc-400 mb-2">
                        WHY THIS MATCHES
                      </span>
                      <p className="text-sm text-zinc-700 leading-relaxed bg-zinc-50 p-3 border border-zinc-100">
                        {evaluation.explanation}
                      </p>
                    </div>

                    {/* 100-Point Algorithmic Breakdown Section */}
                    {relevanceBreakdown && (
                      <div className="pt-3 border-t border-zinc-100">
                        <button
                          type="button"
                          onClick={() => setShowScoreBreakdown(!showScoreBreakdown)}
                          className="w-full flex items-center justify-between p-2.5 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-left transition-colors"
                          aria-expanded={showScoreBreakdown}
                        >
                          <div className="flex items-center gap-2">
                            <Calculator size={14} className="text-emerald-600" />
                            <span className="font-mono text-xs font-semibold text-zinc-800">
                              100-Point Match Arithmetic
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-emerald-600">
                              {relevanceBreakdown.total}/100 pts
                            </span>
                            {showScoreBreakdown ? (
                              <ChevronUp size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </div>
                        </button>

                        {showScoreBreakdown && (
                          <div className="mt-2 p-3 bg-zinc-50 border border-zinc-200 font-mono text-xs space-y-2">
                            <div className="flex justify-between items-center text-zinc-600">
                              <span>Language Alignment:</span>
                              <span className="font-semibold text-zinc-900">
                                {relevanceBreakdown.langScore} / 35
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-zinc-600">
                              <span>Technology & Frameworks:</span>
                              <span className="font-semibold text-zinc-900">
                                {relevanceBreakdown.techScore} / 25
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-zinc-600">
                              <span>Fresh Activity & Recency:</span>
                              <span className="font-semibold text-zinc-900">
                                {relevanceBreakdown.recencyScore} / 15
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-zinc-600">
                              <span>Unclaimed Opportunity:</span>
                              <span className="font-semibold text-zinc-900">
                                {relevanceBreakdown.competitionScore} / 15
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-zinc-600">
                              <span>Experience Level Match:</span>
                              <span className="font-semibold text-zinc-900">
                                {relevanceBreakdown.difficultyScore} / 10
                              </span>
                            </div>
                            {relevanceBreakdown.penalties > 0 && (
                              <div className="flex justify-between items-center text-red-600 border-t border-zinc-200 pt-1">
                                <span>Penalties Deducted:</span>
                                <span className="font-semibold">
                                  -{relevanceBreakdown.penalties}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between items-center border-t border-zinc-300 pt-2 font-semibold text-zinc-900">
                              <span>Deterministic Aggregate:</span>
                              <span className="text-emerald-600">
                                {relevanceBreakdown.total} / 100 pts
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-zinc-50 border border-zinc-200 p-4 text-zinc-500 font-mono text-sm">
                    Not evaluated yet.
                  </div>
                )}
              </section>

              {/* INTERVIEW DEFENSE TALKING POINTS SECTION */}
              {issue && (
                <section aria-labelledby="interview-defense-heading">
                  {(() => {
                    const defense = generateInterviewDefense(
                      issue,
                      userProfile,
                      relevanceBreakdown,
                    );

                    const handleCopyDefense = async () => {
                      const text = `${defense.headline}\n\nElevator Pitch:\n${defense.elevatorPitch}\n\nTalking Points:\n${defense.talkingPoints
                        .map((pt, idx) => `0${idx + 1}. ${pt}`)
                        .join('\n')}`;
                      await navigator.clipboard.writeText(text);
                      setDefenseCopied(true);
                      setTimeout(() => setDefenseCopied(false), 2000);
                    };

                    return (
                      <>
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-2">
                            <Shield size={16} className="text-indigo-600" />
                            <h3
                              id="interview-defense-heading"
                              className="text-xs font-semibold tracking-widest uppercase text-indigo-600"
                            >
                              INTERVIEW DEFENSE CHEAT-SHEET
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyDefense}
                            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-medium text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 transition-colors shadow-sm"
                            title="Copy interview defense notes to clipboard"
                          >
                            {defenseCopied ? (
                              <>
                                <Check size={12} className="text-emerald-600" />
                                <span className="text-emerald-700 font-semibold">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                <span>Copy Notes</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="bg-indigo-50/50 rounded-lg border border-indigo-900 p-5 flex flex-col gap-4">
                          <div>
                            <span className="block font-mono text-[10px] tracking-widest text-indigo-700 uppercase mb-1">
                              Elevator Pitch (30-Second Summary)
                            </span>
                            <p className="text-sm text-zinc-800 leading-relaxed bg-white p-3 border border-indigo-100 font-sans">
                              "{defense.elevatorPitch}"
                            </p>
                          </div>

                          <div>
                            <span className="block font-mono text-[10px] tracking-widest text-indigo-700 uppercase mb-2">
                              Why I Chose This Issue (Key Talking Points)
                            </span>
                            <ul className="space-y-2">
                              {defense.talkingPoints.map((point, idx) => (
                                <li
                                  key={idx}
                                  className="text-xs text-zinc-700 bg-white p-2.5 border border-indigo-100 flex items-start gap-2"
                                >
                                  <span className="font-mono text-indigo-600 font-semibold">
                                    0{idx + 1}.
                                  </span>
                                  <span>{point}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </section>
              )}

              {/* GITHUB FACTS SECTION */}
              <section aria-labelledby="github-facts-heading">
                <div className="flex items-center justify-between mb-4">
                  <h3
                    id="github-facts-heading"
                    className="text-xs font-semibold tracking-widest uppercase text-zinc-400"
                  >
                    SOURCE: GITHUB
                  </h3>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 font-semibold border uppercase tracking-wider ${
                      issue.state === 'open'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600'
                    }`}
                  >
                    {issue.state}
                  </span>
                </div>

                {/* Labels */}
                {issue.labels.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-6">
                    {issue.labels.map((label) => (
                      <span
                        key={label}
                        className="bg-zinc-100 text-zinc-600 font-mono text-[10px] px-2 py-1 border border-zinc-200"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}

                {/* Markdown Body */}
                <div className="bg-white border border-zinc-200 shadow-sm flex flex-col">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-100 bg-zinc-50">
                    <span className="font-mono text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                      Raw Markdown
                    </span>
                    {issue.body && (
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center justify-center p-1 text-zinc-400 hover:text-zinc-900 transition-colors"
                        title="Copy raw markdown"
                      >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    )}
                  </div>
                  <div className="p-4 md:p-6 overflow-x-auto">
                    {issue.body ? (
                      <div className="whitespace-pre-wrap font-mono text-xs md:text-sm leading-relaxed text-zinc-700">
                        {issue.body}
                      </div>
                    ) : (
                      <p className="text-zinc-500 italic text-sm">
                        No description provided by author.
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex justify-end">
                  <a
                    href={issue.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center text-xs font-semibold tracking-widest uppercase text-emerald-600 hover:text-emerald-700 transition-colors"
                  >
                    View on GitHub <ExternalLink size={14} className="ml-1" />
                  </a>
                </div>
              </section>

              {trackedIssue && (
                <p className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">
                  This issue is already in your pipeline. Use its expanded row to update progress,
                  link a pull request, or check GitHub.
                </p>
              )}

              {(!trackedIssue ||
                (trackedIssue.state !== 'ASSIGNED' && trackedIssue.state !== 'COMPLETED')) && (
                <section aria-labelledby="engage-heading" className="pt-6 border-t border-zinc-200">
                  <h3
                    id="engage-heading"
                    className="text-xs font-semibold tracking-widest uppercase text-zinc-400 mb-6"
                  >
                    CLAIM THIS ISSUE
                  </h3>

                  {draftState === 'IDLE' ? (
                    <div className="flex flex-col gap-4">
                      <p className="text-sm text-zinc-600 font-mono">
                        Select a message template to claim this issue:
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <button
                          onClick={handleGenerateAIDraft}
                          className="text-left bg-emerald-50 border border-emerald-200 p-4 hover:border-emerald-600 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-600 group md:col-span-2"
                        >
                          <div className="font-semibold text-emerald-900 mb-1 group-hover:text-emerald-700 transition-colors flex items-center gap-2">
                            ✨ Context-Aware AI Draft
                          </div>
                          <div className="text-xs text-emerald-700 font-mono">
                            Generate a customized, professional claim draft based on the issue
                            description, recent comments, and your developer profile.
                          </div>
                        </button>
                        {CLAIM_TEMPLATES.map((template) => (
                          <button
                            key={template.id}
                            onClick={() => handleSelectTemplate(template.id)}
                            className="text-left bg-white border border-zinc-200 p-4 hover:border-zinc-900 transition-all focus:outline-none focus:ring-2 focus:ring-zinc-900 group"
                          >
                            <div className="font-semibold text-zinc-900 mb-1 group-hover:text-emerald-600 transition-colors">
                              💬 {template.label}
                            </div>
                            <div className="text-xs text-zinc-500 font-mono line-clamp-2">
                              {template.text}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white rounded-lg border border-zinc-900 p-4 flex flex-col gap-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-semibold text-zinc-900">Review & Post Comment</h4>
                          <span className="block font-mono text-[10px] tracking-widest text-emerald-600 mb-1 uppercase">
                            This will post publicly to @{owner}/{repo} #{number}
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            setDraftState('IDLE');
                            setDraftText('');
                            setDraftError(null);
                          }}
                          className="text-zinc-400 hover:text-zinc-900 transition-colors text-xs font-semibold tracking-widest uppercase"
                        >
                          Cancel
                        </button>
                      </div>

                      {draftState === 'GENERATING' ? (
                        <div className="bg-emerald-50 border border-emerald-200 p-8 text-center flex flex-col items-center my-4">
                          <Loader2 size={24} className="animate-spin text-emerald-600 mb-4" />
                          <p className="font-mono text-xs text-emerald-700 uppercase tracking-widest">
                            Generating AI Draft...
                          </p>
                        </div>
                      ) : draftState === 'ERROR' ? (
                        <div className="bg-red-50 border border-red-200 p-6 text-center flex flex-col items-center gap-4 my-4">
                          <div className="font-mono text-sm text-red-600">{draftError}</div>
                          <button
                            onClick={() => setDraftState('IDLE')}
                            className="bg-white text-zinc-700 font-semibold py-2 px-6 border border-zinc-300 hover:bg-zinc-50 text-xs tracking-widest uppercase"
                          >
                            Return to Templates
                          </button>
                        </div>
                      ) : draftState === 'READY' ||
                        draftState === 'EDITING' ||
                        draftState === 'REVIEWING_POST' ? (
                        <>
                          {draftError && (
                            <div className="bg-red-50 border border-red-200 text-red-600 p-3 font-mono text-xs">
                              {draftError}
                            </div>
                          )}

                          <div className="flex flex-col gap-2">
                            <textarea
                              value={draftText}
                              onChange={(e) => {
                                setDraftText(e.target.value);
                                if (draftState === 'READY' || draftState === 'REVIEWING_POST')
                                  setDraftState('EDITING');
                              }}
                              className="w-full h-32 p-4 font-mono text-sm border border-zinc-300 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none resize-y text-zinc-800 bg-white"
                              placeholder="Draft content..."
                              aria-label="Comment Draft Editor"
                            />
                          </div>

                          <div className="flex gap-3 mt-2">
                            <button
                              onClick={handlePostComment}
                              className="w-full bg-emerald-600 text-white font-semibold py-3 border border-emerald-700 active:shadow-none transition-all text-xs tracking-widest uppercase flex justify-center items-center gap-2"
                            >
                              Claim Issue
                            </button>
                          </div>
                        </>
                      ) : draftState === 'POSTING' ? (
                        <div className="bg-zinc-50 border border-zinc-200 p-8 text-center flex flex-col items-center">
                          <Loader2 size={24} className="animate-spin text-zinc-400 mb-4" />
                          <p className="font-mono text-xs text-zinc-500 uppercase tracking-widest">
                            Posting to GitHub...
                          </p>
                        </div>
                      ) : draftState === 'POST_ERROR' ? (
                        <div className="bg-red-50 border border-red-200 p-6 text-center flex flex-col items-center gap-4">
                          <div className="font-mono text-sm text-red-600">{draftError}</div>
                          <div className="flex gap-3 w-full">
                            <button
                              onClick={() => setDraftState('READY')}
                              className="flex-1 bg-white text-zinc-700 font-semibold py-2 border border-zinc-300 hover:bg-zinc-50 text-xs tracking-widest uppercase"
                            >
                              Edit Draft
                            </button>
                            <button
                              onClick={onClose}
                              className="flex-1 bg-red-600 text-white font-semibold py-2 border border-red-700 active:shadow-none transition-all text-xs tracking-widest uppercase"
                            >
                              Return to pipeline
                            </button>
                          </div>
                        </div>
                      ) : draftState === 'POSTED' ? (
                        <div className="bg-emerald-50 border border-emerald-200 p-8 text-center flex flex-col items-center">
                          <CheckCircle size={32} className="text-emerald-500 mb-4" />
                          <h4 className="font-semibold text-emerald-900 text-lg mb-2">
                            Comment Posted
                          </h4>
                          <p className="font-mono text-xs text-emerald-700 mb-6">
                            Your comment was posted to <br /> {owner}/{repo}#{number}
                          </p>

                          {draftError && (
                            <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-3 font-mono text-[10px] mb-4 w-full">
                              {draftError}
                            </div>
                          )}

                          <div className="flex gap-3 w-full">
                            <a
                              href={issue?.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 flex justify-center items-center bg-zinc-900 text-white font-semibold py-3 px-4 rounded-lg border border-zinc-900 active:shadow-none transition-all text-xs tracking-widest uppercase"
                            >
                              View on GitHub <ExternalLink size={14} className="ml-2" />
                            </a>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </section>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
