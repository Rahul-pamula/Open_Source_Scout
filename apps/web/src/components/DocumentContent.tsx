import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { documentationLink, type DocPage } from '../lib/documentation';
import { remarkHeadingIds } from '../lib/documentHeadings';

function CodeBlock({ children }: { children?: ReactNode }) {
  const code = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(code.current?.textContent || '');
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }
  return (
    <div className="not-prose my-6 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-zinc-400">
        <span>Example</span>
        <button
          onClick={copy}
          className="flex items-center gap-1.5 rounded px-2 py-1 text-zinc-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-emerald-400"
          aria-label="Copy code"
        >
          {status === 'copied' ? <Check size={13} /> : <Copy size={13} />}{' '}
          {status === 'copied' ? 'Copied' : 'Copy'}
        </button>
        <span role="status" className="sr-only">
          {status === 'copied'
            ? 'Code copied'
            : status === 'failed'
              ? 'Copy unavailable. Select and copy the example manually.'
              : ''}
        </span>
      </div>
      <pre
        ref={code}
        className="m-0 overflow-x-auto p-5 text-[13px] leading-6 text-zinc-100"
        tabIndex={0}
      >
        {children}
      </pre>
    </div>
  );
}
export function DocumentContent({ page }: { page: DocPage }) {
  const body = page.content.replace(/^# .+\n+/, '');
  return (
    <div className="prose prose-zinc max-w-none prose-headings:scroll-mt-28 prose-headings:font-semibold prose-headings:tracking-tight prose-h2:mt-10 prose-h2:text-xl prose-h3:text-base prose-p:text-[15px] prose-p:leading-7 prose-p:text-zinc-600 prose-li:text-[15px] prose-li:leading-7 prose-li:text-zinc-600 prose-a:font-medium prose-a:text-emerald-700 prose-a:decoration-emerald-200 prose-a:underline-offset-4 prose-blockquote:rounded-r-lg prose-blockquote:border-emerald-500 prose-blockquote:bg-emerald-50/70 prose-blockquote:py-1 prose-blockquote:pr-5 prose-blockquote:not-italic prose-code:break-words prose-code:font-normal prose-code:before:content-none prose-code:after:content-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkHeadingIds]}
        skipHtml
        components={{
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          table: ({ children }) => (
            <div className="my-6 overflow-x-auto rounded-xl border border-zinc-200">
              <table className="!my-0 min-w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:bg-zinc-50 [&_th]:px-4 [&_th]:py-3">
                {children}
              </table>
            </div>
          ),
          a: ({ href, children }) => {
            const target = documentationLink(href || '', page.file);
            return target.startsWith('/docs') ? (
              <Link to={target}>{children}</Link>
            ) : (
              <a href={target}>{children}</a>
            );
          },
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
