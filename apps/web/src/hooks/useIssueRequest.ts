import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { edgeError } from '../services/edgeError';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import type { NormalizedIssue } from '../types';

const DEFAULT_COMMENT = "Hi, I'm interested in working on this issue. Could you assign it to me?";

export function useIssueRequest(
  owner: string,
  repo: string,
  number: string,
  onUpdated?: () => Promise<void>,
) {
  const { session, userProfile } = useAuth();
  const [issue, setIssue] = useState<NormalizedIssue | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState(
    () =>
      (userProfile?.custom_comment_enabled && userProfile.custom_comment_text?.trim()) ||
      DEFAULT_COMMENT,
  );
  const [status, setStatus] = useState<'editing' | 'posting' | 'posted' | 'uncertain'>('editing');
  const [message, setMessage] = useState<string | null>(null);
  const submitting = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const { data, error } = await supabase.functions.invoke('dossier', {
          headers: getGitHubTokenHeaders(),
          signal: controller.signal,
          body: { action: 'get_issue', owner, repo, number },
        });
        if (error || !data?.data) throw new Error('Issue unavailable');
        if (!controller.signal.aborted) setIssue(data.data);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [owner, repo, number, attempt]);

  const post = async () => {
    if (
      submitting.current ||
      status !== 'editing' ||
      !draft.trim() ||
      draft.length > 10000 ||
      issue?.state !== 'open' ||
      issue.isAssigned
    )
      return;
    submitting.current = true;
    setStatus('posting');
    setMessage(null);
    try {
      const { data, error } = await supabase.functions.invoke('engage', {
        headers: getGitHubTokenHeaders(session),
        body: { owner, repo, number, draft: draft.trim(), intent: 'REQUEST_ASSIGNMENT' },
      });
      if (error) throw new Error(await edgeError(error));
      if (!data?.data)
        throw new Error('The response could not be confirmed. Check GitHub before trying again.');
      if (alive.current) {
        setStatus('posted');
        if (data.data.trackingPending)
          setMessage('Your comment is posted. Check GitHub from Saved to finish syncing it.');
      }
    } catch (error) {
      if (alive.current) {
        const detail = error instanceof Error ? error.message : 'Unable to post the comment.';
        const uncertain = /timeout|timed out|fetch|network|could not be confirmed/i.test(detail);
        setStatus(uncertain ? 'uncertain' : 'editing');
        setMessage(
          uncertain
            ? 'We could not confirm whether the comment was posted. Check GitHub before making another request.'
            : detail,
        );
      }
    } finally {
      submitting.current = false;
    }
    // A refresh failure must never turn a confirmed public comment into a retry prompt.
    try {
      await onUpdated?.();
    } catch {
      if (alive.current)
        setMessage(
          'Check GitHub for the latest status. Your pipeline could not refresh; reopen it to sync.',
        );
    }
  };

  return {
    issue,
    loading,
    loadError,
    retry: () => {
      setLoading(true);
      setLoadError(false);
      setAttempt((value) => value + 1);
    },
    draft,
    setDraft,
    status,
    message,
    post,
  };
}
