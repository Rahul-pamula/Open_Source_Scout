import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../services/supabase';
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
  const [scoutedIssues, setScoutedIssues] = useState<ScoutedIssue[]>(() => {
    const cached = sessionStorage.getItem('scout_discovered_issues');
    return cached ? JSON.parse(cached) : [];
  });
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryStatus, setDiscoveryStatus] = useState<string | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [activeQueryTelemetry, setActiveQueryTelemetry] = useState<string | null>(null);
  const [lastScanTime, setLastScanTime] = useState<number | null>(() => {
    const cached = sessionStorage.getItem('scout_last_scan_time');
    return cached ? parseInt(cached, 10) : null;
  });

  // Sync to sessionStorage
  useEffect(() => {
    if (scoutedIssues.length > 0) {
      sessionStorage.setItem('scout_discovered_issues', JSON.stringify(scoutedIssues));
    }
    if (lastScanTime) {
      sessionStorage.setItem('scout_last_scan_time', lastScanTime.toString());
    }
  }, [scoutedIssues, lastScanTime]);

  const handleDiscover = useCallback(async () => {
    if (isDiscovering) return;
    try {
      setIsDiscovering(true);
      setDiscoveryError(null);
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
        includeTopic: true,
      });
      const fallbackRepoQuery = buildRepoDiscoveryQuery({
        skills: effectiveSkills,
        experienceLevel: effectiveLevel,
        focusMode: prefs.focusMode,
        minStars: prefs.minStars,
        customOrgs: prefs.customOrgs,
        includeTopic: false,
      });
      const issueFilters = buildIssueFiltersForRepoStage({
        experienceLevel: effectiveLevel,
        contestationMode: 'fresh',
      });
      setActiveQueryTelemetry(repoQuery ? `[Repo-First] ${repoQuery}` : dynamicSearchQuery);

      // Fetch issues using Two-Stage Repo-First Search (stars + topics) with star-enforced fallback
      const { data: searchData, error: searchError } = await supabase.functions.invoke('search', {
        body: {
          query: dynamicSearchQuery,
          repoQuery,
          fallbackRepoQuery: fallbackRepoQuery !== repoQuery ? fallbackRepoQuery : null,
          issueFilters,
          minStars: prefs.focusMode === 'all' ? 0 : prefs.minStars,
          limit: 25,
        },
      });

      if (searchError) throw new Error('Failed to fetch from GitHub: ' + searchError.message);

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
          { body: { query: relaxedQuery, limit: 50 } },
        );

        if (!relaxedError && relaxedData?.data && relaxedData.data.length > 0) {
          rawEligibleIssues = relaxedData.data;
          onNotify?.('success', 'Broadened search parameters to find opportunities');
        } else {
          setDiscoveryStatus(null);
          setDiscoveryError(
            "Scout couldn't find a strong match yet. Try updating your Agent Directives.",
          );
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

      // Deduplicate by (repoName + title) and enforce Repo Diversity Cap (max 2 issues per repo)
      const MAX_PER_REPO = 2;
      const seenRepoTitle = new Set<string>();
      const repoCounts = new Map<string, number>();
      const diverseIssues: ScoutedIssue[] = [];
      const overflowIssues: ScoutedIssue[] = [];

      for (const issue of rankedIssues) {
        const repoKey = (issue.repoName || '').toLowerCase();
        const titleKey = `${repoKey}::${(issue.title || '').trim().toLowerCase()}`;
        if (seenRepoTitle.has(titleKey)) continue;
        seenRepoTitle.add(titleKey);

        const count = repoCounts.get(repoKey) ?? 0;
        if (count < MAX_PER_REPO) {
          repoCounts.set(repoKey, count + 1);
          diverseIssues.push(issue);
        } else {
          overflowIssues.push(issue);
        }
      }

      const newIssues =
        diverseIssues.length >= 4
          ? diverseIssues.slice(0, 10)
          : [...diverseIssues, ...overflowIssues].slice(0, 6);

      if (newIssues.length === 0) {
        setDiscoveryStatus(null);
        setDiscoveryError('Found issues, but they are already in your Active Pipeline.');
        setLastScanTime(Date.now());
        setIsDiscovering(false);
        return;
      }

      setScoutedIssues(newIssues as ScoutedIssue[]);
      setDiscoveryError(null);
      setDiscoveryStatus(null);
      setLastScanTime(Date.now());
    } catch (err: any) {
      setDiscoveryError(err.message || 'Scout encountered an error during discovery.');
      setDiscoveryStatus(null);
    } finally {
      setIsDiscovering(false);
    }
  }, [
    isDiscovering,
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
        hasAutoScanned.current = true;
        handleDiscover();
      }
    }
  }, [userProfile, scoutedIssues.length, lastScanTime, isDiscovering, handleDiscover]);

  return {
    scoutedIssues,
    setScoutedIssues,
    isDiscovering,
    discoveryStatus,
    discoveryError,
    setDiscoveryError,
    lastScanTime,
    activeQueryTelemetry,
    handleDiscover,
  };
}
