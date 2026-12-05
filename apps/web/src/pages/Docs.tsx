import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronRight, Menu, Search, X } from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

const source = import.meta.glob('../content/user-guide/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const title = (name: string) => name.replace(/^\d+_/, '').replace(/\.md$/, '').replaceAll('_', ' ');
const documents = Object.entries(source)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([file, content]) => {
    const relative = file.replace('../content/user-guide/', '');
    const [folder, name] = relative.split('/');
    return {
      path: relative.replace('.md', '').toLowerCase(),
      title: title(name),
      group: title(folder),
      content: content as string,
    };
  });
const welcome = '01_getting_started/01_welcome';
const aliases: Record<string, string> = {
  '01_welcome_to_scout': welcome,
  '01_getting_started/02_core_concepts': welcome,
  '01_getting_started/03_profile_setup': '01_getting_started/02_profile',
  '03_v1_cloud_dashboard/02_issue_scanner': '02_contributing/01_discovery',
  '03_v1_cloud_dashboard/04_pipeline_management': '02_contributing/02_your_pipeline',
  '04_advanced_reference/02_troubleshooting': '03_help/01_troubleshooting',
};
export function Docs() {
  const { pathname } = useLocation();
  const requested =
    pathname
      .replace(/^\/docs\/?/, '')
      .replace(/\/$/, '')
      .toLowerCase() || welcome;
  const path = aliases[requested] || requested;
  const current = documents.find((doc) => doc.path === path);
  const index = documents.findIndex((doc) => doc.path === path);
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const visible = documents.filter((doc) =>
    `${doc.title} ${doc.content}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const groups = [...new Set(visible.map((doc) => doc.group))];
  return (
    <div className="min-h-screen bg-white">
      <a
        href="#guide-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:p-3"
      >
        Skip to guide
      </a>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-200 bg-white/95 px-5 backdrop-blur-sm lg:px-8">
        <Link to="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="h-8 w-8" />
          GitPick{' '}
          <span className="ml-2 border-l border-zinc-200 pl-3 text-sm font-normal text-zinc-500">
            Docs
          </span>
        </Link>
        <div className="flex items-center gap-4">
          <Link to="/app" className="text-sm font-medium text-emerald-700">
            Open app <span aria-hidden="true">↗</span>
          </Link>
          <button
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-lg p-2 hover:bg-zinc-100 md:hidden"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl">
        <aside
          className={`${mobileOpen ? 'block' : 'hidden'} fixed inset-x-0 bottom-0 top-16 z-20 w-full overflow-y-auto border-r border-zinc-100 bg-white p-5 md:sticky md:top-16 md:block md:h-[calc(100vh-4rem)] md:w-64 md:shrink-0 lg:w-72 lg:p-7`}
        >
          <label className="mb-7 flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
            <Search size={15} className="text-zinc-400" />
            <input
              aria-label="Search documentation"
              placeholder="Search the guide…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full min-w-0 bg-transparent text-sm outline-none"
            />
          </label>
          <nav aria-label="Documentation" className="space-y-7">
            {groups.map((group) => (
              <section key={group}>
                <h2 className="mb-2 px-3 text-xs font-semibold text-zinc-400">{group}</h2>
                <ul className="space-y-1">
                  {visible
                    .filter((doc) => doc.group === group)
                    .map((doc) => (
                      <li key={doc.path}>
                        <Link
                          to={`/docs/${doc.path}`}
                          aria-current={doc.path === path ? 'page' : undefined}
                          onClick={() => setMobileOpen(false)}
                          className={`block rounded-lg px-3 py-2 text-sm transition-colors ${doc.path === path ? 'bg-emerald-50 font-medium text-emerald-800' : 'text-zinc-600 hover:bg-zinc-50'}`}
                        >
                          {doc.title}
                        </Link>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </nav>
          {visible.length === 0 && (
            <p role="status" className="text-sm text-zinc-500">
              No guides match this search.
            </p>
          )}
          <a
            href="https://github.com/Rahul-pamula/gitpick/tree/main/docs"
            className="mt-8 block border-t border-zinc-100 px-3 pt-5 text-xs text-zinc-500"
          >
            Engineering reference ↗
          </a>
        </aside>
        <main id="guide-content" className="min-w-0 flex-1 px-5 py-8 sm:px-10 lg:px-16 lg:py-12">
          <div className="mx-auto max-w-3xl">
            <div className="mb-6 flex items-center gap-2 text-xs text-zinc-400">
              <Link to="/docs">Guide</Link>
              <ChevronRight size={12} />
              <span>{current?.group || 'Help'}</span>
            </div>
            <MarkdownRenderer
              content={
                current?.content ||
                '# Guide not found\n\nThis page may have moved. Choose a topic from the navigation, or return to the start guide.'
              }
            />
            {!current && (
              <Link to="/docs" className="mt-6 inline-flex text-sm font-medium text-emerald-700">
                Start with GitPick →
              </Link>
            )}
            {current && (
              <nav
                aria-label="Guide pages"
                className="mt-12 grid grid-cols-1 gap-3 border-t border-zinc-100 pt-6 sm:grid-cols-2"
              >
                {index > 0 ? (
                  <Link
                    className="rounded-xl border border-zinc-200 p-4 text-sm hover:bg-zinc-50"
                    to={`/docs/${documents[index - 1].path}`}
                  >
                    <span className="mb-2 flex items-center gap-1 text-xs text-zinc-400">
                      <ArrowLeft size={12} />
                      Previous
                    </span>
                    {documents[index - 1].title}
                  </Link>
                ) : (
                  <span />
                )}
                {index < documents.length - 1 && (
                  <Link
                    className="rounded-xl border border-zinc-200 p-4 text-sm hover:bg-zinc-50"
                    to={`/docs/${documents[index + 1].path}`}
                  >
                    <span className="mb-2 flex items-center gap-1 text-xs text-zinc-400">
                      Next
                      <ArrowRight size={12} />
                    </span>
                    {documents[index + 1].title}
                  </Link>
                )}
              </nav>
            )}
            <p className="mt-8 text-xs text-zinc-400">
              GitPick user guide · Maintained alongside the application
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
