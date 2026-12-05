import { useRef, useState } from 'react';
import { ActionDialog } from './ActionDialog';
import { supabase, getGitHubTokenHeaders } from '../services/supabase';
import { edgeError } from '../services/edgeError';

export function AddIssueDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    if (!/^https:\/\/github\.com\/[^/?#]+\/[^/?#]+\/issues\/\d+\/?(?:[?#].*)?$/i.test(url.trim())) {
      setError('Paste a GitHub issue link, such as https://github.com/owner/repo/issues/123.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const parsed = new URL(url.trim());
      const { error: failure } = await supabase.functions.invoke('tracking', {
        headers: getGitHubTokenHeaders(),
        body: { action: 'fetch_and_save', github_url: `${parsed.origin}${parsed.pathname}` },
        signal: AbortSignal.timeout(20000),
      });
      if (failure) throw new Error(await edgeError(failure));
      await onSaved();
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save this issue.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <ActionDialog title="Add GitHub issue" busy={busy} onClose={onClose}>
      <form onSubmit={(event) => void save(event)} className="space-y-4">
        <p className="text-sm leading-6 text-zinc-600">
          Found an issue elsewhere? Add its link to your Saved list and track it here.
        </p>
        <label className="block text-sm font-medium" htmlFor="external-issue">
          GitHub issue URL
        </label>
        <input
          id="external-issue"
          type="url"
          required
          value={url}
          disabled={busy}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://github.com/owner/repo/issues/123"
          className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:outline-emerald-600"
        />
        <p className="text-xs text-zinc-500">Adds to Saved. No comment will be posted.</p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save issue'}
        </button>
      </form>
    </ActionDialog>
  );
}
