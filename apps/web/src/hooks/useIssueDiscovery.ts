import { useState, useEffect, useRef, useCallback } from 'react';
import { edgeError } from '../services/edgeError';
import { readDiscoveryCache, writeDiscoveryCache } from '../services/discoveryCache';
import { selectDiverseIssues } from '../utils/discoveryResults';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import type { ScoutedIssue, Task, NormalizedIssue } from '../types';
import type { ExperienceLevel } from '../types/user';
import { buildGitHubSearchQuery, buildRelaxedGitHubSearchQuery } from '../utils/queryBuilder';

import { calculateRelevanceScore } from '../utils/relevanceScorer';
import { evaluateCommentContestation } from '../utils/claimDetector';
import {
  buildRepoDiscoveryQuery,
  buildIssueFiltersForRepoStage,
  buildCuratedOrgIssueQuery,
} from '../utils/queryBuilder';
import { getDiscoveryPreferences } from '../utils/discoveryPreferences';

interface UseIssueDiscoveryOptions {
  userProfile: { bio?: string; skills?: string[]; experience_level?: ExperienceLevel } | null;
  authExperienceLevel?: ExperienceLevel | null;
  authSkills?: string[];
  trackedIssues: Task[];
  onNotify?: (type: 'success' | 'error', message: string) => void;
}

export function useIssueDiscovery({
  userProfile,
  authExperienceLevel,
  authSkills,
  trackedIssues,
  onNotify,
}: UseIssueDiscoveryOptions) {
  const [cached] = useState(readDiscoveryCache);
  const [scoutedIssues, setScoutedIssues] = useState<ScoutedIssue[]>(cached.issues);
  const scanInFlight = useRef(false);
  const scanController = useRef<AbortController | null>(null);
  useEffect(() => () => scanController.current?.abort(), []);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryStatus, setDiscoveryStatus] = useState<string | null>(null);
  const [discoveryNeedsReconnect, setDiscoveryNeedsReconnect] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [activeQueryTelemetry, setActiveQueryTelemetry] = useState<string | null>(null);
  const [lastScanTime, setLastScanTime] = useState<number | null>(cached.scannedAt);

  useEffect(() => {
    writeDiscoveryCache(scoutedIssues, lastScanTime);
  }, [scoutedIssues, lastScanTime]);

  const handleDiscover = useCallback(async () => {
    if (scanInFlight.current) return;
    scanInFlight.current = true;
    const controller = new AbortController();
    scanController.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
    try {
      setIsDiscovering(true);
      setDiscoveryError(null);
      setDiscoveryNeedsReconnect(false);
      setDiscoveryStatus('Searching GitHub...');

      const effectiveSkills = userProfile?.skills || authSkills;
      const effectiveLevel = userProfile?.experience_level || authExperienceLevel || 'Beginner';
      const prefs = getDiscoveryPreferences();

      const dynamicSearchQuery =
        prefs.focusMode === 'global' && prefs.customOrgs.length > 0
          ? buildCuratedOrgIssueQuery({
              skills: effectiveSkills,
              experienceLevel: effectiveLevel,
              focusMode: prefs.focusMode,
              customOrgs: prefs.customOrgs,
            })
          : buildGitHubSearchQuery({
              skills: effectiveSkills,
              experienceLevel: effectiveLevel,
            });
      const repoQuery = buildRepoDiscoveryQuery({
        skills: effectiveSkills,
        experienceLevel: effectiveLevel,
        focusMode: prefs.focusMode,
        minStars: prefs.minStars,
        customOrgs: prefs.customOrgs,
        includeTopic: false,
      });
      const fallbackRepoQuery = null;
      const issueFilters = buildIssueFiltersForRepoStage({
        experienceLevel: effectiveLevel,
        contestationMode: 'fresh',
      });
      setActiveQueryTelemetry(repoQuery ? `[Repo-First] ${repoQuery}` : dynamicSearchQuery);

      // Fetch issues using Two-Stage Repo-First Search (stars + topics) with star-enforced fallback
      const { data: searchData, error: searchError } = await supabase.functions.invoke('search', {
        headers: getGitHubTokenHeaders(),
        signal,
        body: {
          query: dynamicSearchQuery,
          repoQuery,
          fallbackRepoQuery: fallbackRepoQuery !== repoQuery ? fallbackRepoQuery : null,
          issueFilters,
          minStars: prefs.focusMode === 'all' ? 0 : prefs.minStars,
          limit: 25,
        },
      });

      if (controller.signal.aborted) return;
      if (searchError) {
        setDiscoveryNeedsReconnect(
          searchError.context instanceof Response && searchError.context.status === 401,
        );
        throw new Error(await edgeError(searchError));
      }

      let rawEligibleIssues: NormalizedIssue[] = searchData.data || [];

      if (rawEligibleIssues.length === 0) {
        setDiscoveryStatus('Broadening search parameters...');
        const relaxedQuery = buildRelaxedGitHubSearchQuery({
          skills: userProfile?.skills || authSkills,
          experienceLevel: userProfile?.experience_level || authExperienceLevel || 'Beginner',
        });
        setActiveQueryTelemetry(relaxedQuery);

        const { data: relaxedData, error: relaxedError } = await supabase.functions.invoke(
          'search',
          {
            headers: getGitHubTokenHeaders(),
            signal,
            body: {
              query: relaxedQuery,
              minStars: prefs.focusMode === 'all' ? 0 : prefs.minStars,
              limit: 25,
            },
          },
        );

        if (controller.signal.aborted) return;
        if (relaxedError) {
          setDiscoveryNeedsReconnect(
            relaxedError.context instanceof Response && relaxedError.context.status === 401,
          );
          throw new Error(await edgeError(relaxedError));
        }
        if (!relaxedError && relaxedData?.data && relaxedData.data.length > 0) {
          rawEligibleIssues = relaxedData.data;
          onNotify?.('success', 'Broadened search parameters to find opportunities');
        } else {
          setDiscoveryStatus(null);
          setDiscoveryError(
            'No matching issues found yet. Try adding skills to your profile or choosing a broader repository preference.',
          );
          setScoutedIssues([]);
          setLastScanTime(Date.now());
          setIsDiscovering(false);
          return;
        }
      }

      setDiscoveryStatus('Filtering candidates...');

      // Filter out issues already in the pipeline
      const currentTrackedUrls = new Set(
        trackedIssues.map((t) => t.external_url || t.github_issue_url).filter(Boolean),
      );
      const untrackedIssues = rawEligibleIssues.filter(
        (issue) => !currentTrackedUrls.has(issue.url),
      );

      // Score each candidate issue using the 100-point mathematical relevance engine
      const scoredIssues: ScoutedIssue[] = untrackedIssues.map((issue) => {
        const target = {
          title: issue.title,
          body: issue.body,
          labels: issue.labels,
          language: issue.language,
          repository_topics: issue.repositoryTopics,
          updated_at: issue.updatedAt || issue.createdAt,
          created_at: issue.createdAt,
          comments: issue.commentsCount,
        };

        const effectiveProfile = {
          skills: userProfile?.skills || authSkills || [],
          experience_level: userProfile?.experience_level || authExperienceLevel || 'Beginner',
        };

        const breakdown = calculateRelevanceScore(target, effectiveProfile);
        const contestation = evaluateCommentContestation(
          issue.commentsCount ?? 0,
          [],
          issue.isAssigned,
        );

        return {
          ...issue,
          relevanceScore: breakdown.total,
          relevanceBreakdown: breakdown,
          contestation,
        };
      });

      // Deterministic ranking: Prioritize uncontested issues first, then relevanceScore, then recency
      // Filter out heavily contested issues from the candidate discovery stream
      const viableIssues = scoredIssues.filter((issue) => !issue.contestation?.isContested);
      // Fallback to all scored candidates if filtering yields too few issues
      const candidatePool = viableIssues.length >= 3 ? viableIssues : scoredIssues;

      const rankedIssues = candidatePool.sort((a, b) => {
        // Uncontested priority
        const contestationPriority =
          (a.contestation?.isContested ? 1 : 0) - (b.contestation?.isContested ? 1 : 0);
        if (contestationPriority !== 0) return contestationPriority;

        const scoreDiff = (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });

      const newIssues = selectDiverseIssues(rankedIssues);

      if (newIssues.length === 0) {
        setDiscoveryStatus(null);
        setScoutedIssues([]);
        setDiscoveryError(
          'These issues are already in your pipeline. Try a broader repository preference.',
        );
        setLastScanTime(Date.now());
        setIsDiscovering(false);
        return;
      }

      setScoutedIssues(newIssues as ScoutedIssue[]);
      setDiscoveryError(null);
      setDiscoveryStatus(null);
      setLastScanTime(Date.now());
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setDiscoveryError(
        signal.aborted
          ? 'The search took too long. Please try again.'
          : err instanceof Error
            ? err.message
            : 'We could not complete the search. Please try again.',
      );
      setDiscoveryStatus(null);
    } finally {
      scanInFlight.current = false;
      if (!controller.signal.aborted) setIsDiscovering(false);
    }
  }, [
    userProfile?.skills,
    userProfile?.experience_level,
    authSkills,
    authExperienceLevel,
    trackedIssues,
    onNotify,
  ]);

  // Auto-trigger discovery if we have a profile, no cached issues, and haven't scanned recently
  const hasAutoScanned = useRef(false);
  useEffect(() => {
    if (userProfile && scoutedIssues.length === 0 && !isDiscovering && !hasAutoScanned.current) {
      const now = Date.now();
      const fifteenMinutes = 15 * 60 * 1000;
      if (!lastScanTime || now - lastScanTime > fifteenMinutes) {
        const timer = setTimeout(() => {
          hasAutoScanned.current = true;
          void handleDiscover();
        }, 0);
        return () => clearTimeout(timer);
      }
    }
  }, [userProfile, scoutedIssues.length, lastScanTime, isDiscovering, handleDiscover]);

  return {
    scoutedIssues,
    setScoutedIssues,
    isDiscovering,
    discoveryStatus,
    discoveryError,
    discoveryNeedsReconnect,
    setDiscoveryError,
    lastScanTime,
    activeQueryTelemetry,
    handleDiscover,
  };
}
