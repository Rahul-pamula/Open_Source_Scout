import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="prose prose-zinc max-w-none prose-headings:font-semibold prose-headings:tracking-tight prose-p:leading-7 prose-p:text-zinc-600 prose-li:text-zinc-600 prose-a:text-emerald-700 prose-pre:overflow-x-auto prose-pre:rounded-xl prose-pre:bg-zinc-900 prose-table:text-sm">
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
        {content}
      </ReactMarkdown>
    </div>
  );
}
