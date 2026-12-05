import { useState } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import type { Task } from '../types';
import { safeWebUrl } from '../utils/pipelineStage';

export function InterviewPreparation({ issue }: { issue: Task }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const template = [
    `# ${issue.title}`,
    `Repository: ${issue.repo_name || 'Add repository'}`,
    `Issue: ${safeWebUrl(issue.external_url || issue.github_issue_url) || 'Add issue link'}`,
    `Pull request: ${safeWebUrl(issue.pr_url) || 'Add merged PR link'}`,
    '',
    '## Problem',
    '[What was broken or missing? Who did it affect?]',
    '',
    '## My contribution',
    '[What did I personally change? Link the relevant diff.]',
    '',
    '## Decisions and trade-offs',
    '[Which alternatives did I consider, and why did I choose this approach?]',
    '',
    '## Validation and review',
    '[Which tests did I run? What feedback did the maintainer give?]',
    '',
    '## Result and learning',
    '[Link the merged PR. Include only verified outcomes; do not invent impact metrics.]',
    '',
    '## 30-second summary',
    '[Problem → my change → validation → result.]',
  ].join('\n');

  async function copy() {
    try {
      await navigator.clipboard.writeText(template);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <details className="mb-4 rounded-lg border border-zinc-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg p-3 text-sm font-medium text-zinc-800 focus-visible:outline-2 focus-visible:outline-emerald-600">
        Prepare interview notes <ChevronDown size={15} className="shrink-0" />
      </summary>
      <div className="space-y-3 px-3 pb-3 text-sm leading-6 text-zinc-600">
        <p>
          Tell the story of the work you actually did. Copy this outline into your notes, fill it
          in, and attach the document below.
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>The problem and who it affected.</li>
          <li>Your changes and the alternatives you considered.</li>
          <li>Tests, maintainer feedback, and the merged PR.</li>
          <li>The result and what you learned.</li>
        </ol>
        <p className="text-xs text-zinc-500">A reusable outline, with no AI generation.</p>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy notes template'}
        </button>
        {copyError && (
          <div role="alert">
            <p className="mb-2 text-xs">
              Clipboard unavailable. Select and copy the outline below.
            </p>
            <textarea
              readOnly
              aria-label="Interview notes template"
              value={template}
              rows={10}
              className="w-full rounded-lg border border-zinc-200 p-3 text-xs"
            />
          </div>
        )}
      </div>
    </details>
  );
}
