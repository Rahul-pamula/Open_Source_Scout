import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Code2,
  Compass,
  FileText,
  GitPullRequest,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { DocumentContent } from '../components/DocumentContent';
import { docAliases, docSections, documents, type DocSection } from '../lib/documentation';
import { extractHeadings } from '../lib/documentHeadings';

const sectionIcons = {
  'Getting started': BookOpen,
  Guides: Compass,
  Reference: Code2,
  Contributing: GitPullRequest,
  Advanced: Settings2,
  Project: ShieldCheck,
};
const sectionDescriptions: Record<DocSection, string> = {
  'Getting started': 'Set up your account and make your first move.',
  Guides: 'Practical steps for the work you do every day.',
  Reference: 'Understand the contracts behind the application.',
  Contributing: 'Build, verify, and release changes to GitPick.',
  Advanced: 'Optional tools for your own environment.',
  Project: 'What is available and what comes next.',
};

export function Docs() {
  const { pathname, hash } = useLocation();
  const requested = pathname
    .replace(/^\/docs\/?/, '')
    .replace(/\/$/, '')
    .toLowerCase();
  const current = documents.find((doc) => doc.slug === requested);
  const isHome = requested === '';
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const navigationButton = useRef<HTMLButtonElement>(null);
  const article = useRef<HTMLElement>(null);
  const headings = current
    ? extractHeadings(current.content).filter((heading) => heading.level > 1)
    : [];
  const pageTitle = current?.content.match(/^# (.+)/)?.[1] || 'Page not found';
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = documents.filter((doc) =>
    terms.every((term) =>
      `${doc.title} ${doc.description} ${doc.content}`.toLowerCase().includes(term),
    ),
  );
  const index = current ? documents.indexOf(current) : -1;

  useEffect(() => {
    const previous = document.title;
    document.title = `${isHome ? 'Documentation' : pageTitle} · GitPick`;
    return () => {
      document.title = previous;
    };
  }, [isHome, pageTitle]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (hash) {
        let id = hash.slice(1);
        try {
          id = decodeURIComponent(id);
        } catch {
          /* Keep malformed fragment as text. */
        }
        document.getElementById(id)?.scrollIntoView();
      } else window.scrollTo({ top: 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMobileOpen(true);
        requestAnimationFrame(() => search.current?.focus());
      }
      if (event.key === 'Escape') {
        setMobileOpen(false);
        search.current?.blur();
        if (window.innerWidth < 768) navigationButton.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  function followLink() {
    setMobileOpen(false);
    setQuery('');
    requestAnimationFrame(() => article.current?.focus({ preventScroll: true }));
  }
  const tableOfContents = (
    <nav aria-label="On this page" className="space-y-3">
      {headings.map((heading) => (
        <a
          key={heading.id}
          href={`#${heading.id}`}
          className={`block text-[13px] leading-5 text-zinc-500 transition-colors hover:text-emerald-700 focus-visible:outline-emerald-600 ${heading.level === 3 ? 'pl-3' : ''}`}
        >
          {heading.text}
        </a>
      ))}
    </nav>
  );
  if (docAliases[requested])
    return <Navigate to={`/docs/${docAliases[requested]}${hash}`} replace />;

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <a
        href="#docs-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3 focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1536px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 sm:gap-4">
            <Brand />
            <span className="hidden border-l border-zinc-200 pl-3 text-sm text-zinc-500 min-[380px]:block sm:pl-4">
              Docs
            </span>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <a
              href="https://github.com/Rahul-pamula/gitpick"
              className="hidden text-sm text-zinc-500 hover:text-zinc-900 sm:inline-flex"
            >
              GitHub <ArrowUpRight size={14} className="ml-1" />
            </a>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-700 sm:text-sm"
            >
              Open app <ArrowUpRight size={14} />
            </Link>
            <button
              ref={navigationButton}
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileOpen}
              aria-controls="docs-navigation"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-lg p-2 hover:bg-zinc-100 md:hidden"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1536px] md:flex">
        <aside
          id="docs-navigation"
          className={`${mobileOpen ? 'block' : 'hidden'} border-b border-zinc-200 bg-zinc-50/40 px-4 py-6 md:sticky md:top-16 md:block md:h-[calc(100vh-4rem)] md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:px-5 lg:w-64 lg:px-6`}
        >
          <label className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2.5 shadow-xs focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/10">
            <Search size={15} className="shrink-0 text-zinc-400" />
            <input
              ref={search}
              aria-label="Search documentation"
              placeholder="Search docs…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full min-w-0 bg-transparent text-sm outline-none"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  search.current?.focus();
                }}
              >
                <X size={14} />
              </button>
            ) : (
              <kbd className="hidden shrink-0 rounded border border-zinc-200 px-1 text-[10px] text-zinc-400 lg:block">
                ⌘ K
              </kbd>
            )}
          </label>
          {query && (
            <p role="status" className="mt-3 text-xs text-zinc-500">
              {visible.length} {visible.length === 1 ? 'page' : 'pages'} found
            </p>
          )}
          <nav aria-label="Documentation" className="mt-6 space-y-6">
            {!query && (
              <Link
                to="/docs"
                onClick={followLink}
                aria-current={isHome ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${isHome ? 'bg-emerald-50 font-medium text-emerald-800' : 'text-zinc-600 hover:bg-zinc-100'}`}
              >
                <BookOpen size={16} /> Overview
              </Link>
            )}
            {docSections.map((section) => {
              const pages = visible.filter((doc) => doc.section === section);
              if (!pages.length) return null;
              return (
                <section key={section}>
                  <h2 className="mb-2 px-3 text-xs font-semibold text-zinc-900">{section}</h2>
                  <ul className="space-y-0.5">
                    {pages.map((doc) => (
                      <li key={doc.slug}>
                        <Link
                          to={`/docs/${doc.slug}`}
                          onClick={followLink}
                          aria-current={doc.slug === requested ? 'page' : undefined}
                          className={`block rounded-lg px-3 py-2 text-[13px] leading-5 transition-colors ${doc.slug === requested ? 'bg-emerald-50 font-medium text-emerald-800' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'}`}
                        >
                          {doc.title}
                          {query && (
                            <span className="mt-1 block text-xs font-normal leading-5 text-zinc-500">
                              {doc.description}
                            </span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {!visible.length && (
              <div className="px-3 text-sm text-zinc-500">
                <p>No pages match “{query}”.</p>
                <button onClick={() => setQuery('')} className="mt-3 font-medium text-emerald-700">
                  Clear search
                </button>
              </div>
            )}
          </nav>
          <a
            href="https://github.com/Rahul-pamula/gitpick/issues/new/choose"
            className="mt-8 flex items-center gap-2 border-t border-zinc-200 pt-5 text-xs text-zinc-500 hover:text-zinc-900"
          >
            Report a docs issue <ArrowUpRight size={13} />
          </a>
        </aside>
        <main
          ref={article}
          tabIndex={-1}
          id="docs-content"
          className="min-w-0 flex-1 px-5 py-9 outline-none sm:px-9 lg:px-12 lg:py-12"
        >
          {isHome ? (
            <div className="mx-auto max-w-5xl">
              <div className="max-w-2xl">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
                  Learn. Contribute. Build.
                </span>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-[40px] sm:leading-tight">
                  GitPick documentation
                </h1>
                <p className="mt-4 text-base leading-7 text-zinc-500 sm:text-lg">
                  Find work that fits your skills. Understand every step from your first request to
                  a merged contribution.
                </p>
              </div>
              <div className="mt-8 grid gap-4 lg:grid-cols-3">
                {[
                  {
                    slug: 'quickstart',
                    icon: BookOpen,
                    title: 'Start contributing',
                    text: 'Sign in, find an issue, and make your first request.',
                  },
                  {
                    slug: 'manage-contributions',
                    icon: GitPullRequest,
                    title: 'Follow your work',
                    text: 'Keep requests, assignments, and pull requests in order.',
                  },
                  {
                    slug: 'local-development',
                    icon: Code2,
                    title: 'Build with GitPick',
                    text: 'Set up the codebase and understand the system.',
                  },
                ].map(({ slug, icon: Icon, title, text }, i) => (
                  <Link
                    key={slug}
                    to={`/docs/${slug}`}
                    className={`group rounded-xl border p-5 transition-colors ${i === 0 ? 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50' : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'}`}
                  >
                    <Icon size={22} className={i === 0 ? 'text-emerald-700' : 'text-zinc-600'} />
                    <h2 className="mt-5 flex items-center justify-between gap-2 text-sm font-semibold">
                      {title}
                      <ArrowRight
                        size={15}
                        className="text-zinc-400 group-hover:text-emerald-700"
                      />
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-zinc-500">{text}</p>
                  </Link>
                ))}
              </div>
              <div className="mt-12 border-t border-zinc-200 pt-9">
                <h2 className="text-lg font-semibold tracking-tight">Explore the documentation</h2>
                <div className="mt-7 grid gap-x-10 gap-y-9 sm:grid-cols-2 xl:grid-cols-3">
                  {docSections.map((section) => {
                    const Icon = sectionIcons[section];
                    return (
                      <section key={section}>
                        <h3 className="flex items-center gap-2 text-sm font-semibold">
                          <Icon size={16} className="text-zinc-400" />
                          {section}
                        </h3>
                        <p className="mt-2 text-xs leading-5 text-zinc-500">
                          {sectionDescriptions[section]}
                        </p>
                        <ul className="mt-3 space-y-1">
                          {documents
                            .filter((doc) => doc.section === section)
                            .map((doc) => (
                              <li key={doc.slug}>
                                <Link
                                  to={`/docs/${doc.slug}`}
                                  className="inline-flex items-center gap-1 py-1 text-sm text-zinc-600 hover:text-emerald-700"
                                >
                                  {doc.title}
                                  <ChevronRight size={12} className="text-zinc-300" />
                                </Link>
                              </li>
                            ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              </div>
              <p className="mt-12 border-t border-zinc-200 pt-6 text-xs leading-6 text-zinc-500">
                Browser-first, hosted on GitHub Pages. Your own backend and the local MCP companion
                are optional.
              </p>
            </div>
          ) : current ? (
            <div className="mx-auto flex max-w-5xl gap-10 xl:gap-14">
              <article className="min-w-0 flex-1 max-w-[760px]">
                <div className="mb-5 flex items-center gap-2 text-xs text-zinc-500">
                  <Link to="/docs" className="hover:text-emerald-700">
                    Docs
                  </Link>
                  <ChevronRight size={12} />
                  <span>{current.section}</span>
                </div>
                <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
                  {pageTitle}
                </h1>
                <p className="mt-4 text-base leading-7 text-zinc-500">{current.description}</p>
                <div className="mb-8 mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-zinc-200 pb-7 text-xs text-zinc-400">
                  <span>{current.minutes} min read</span>
                  <a
                    className="inline-flex items-center gap-1 hover:text-emerald-700"
                    href={`https://github.com/Rahul-pamula/gitpick/edit/main/docs/${current.file}`}
                  >
                    Edit this page <ArrowUpRight size={12} />
                  </a>
                </div>
                {headings.length > 1 && (
                  <details className="mb-8 rounded-lg border border-zinc-200 p-4 xl:hidden">
                    <summary className="cursor-pointer text-sm font-medium">On this page</summary>
                    <div className="pt-4">{tableOfContents}</div>
                  </details>
                )}
                <DocumentContent key={current.slug} page={current} />
                <nav
                  aria-label="Guide pages"
                  className="mt-12 grid gap-3 border-t border-zinc-200 pt-6 sm:grid-cols-2"
                >
                  {index > 0 ? (
                    <Link
                      to={`/docs/${documents[index - 1].slug}`}
                      className="rounded-xl border border-zinc-200 p-4 hover:border-emerald-300"
                    >
                      <span className="mb-2 flex items-center gap-1 text-xs text-zinc-400">
                        <ArrowLeft size={12} />
                        Previous
                      </span>
                      <span className="text-sm font-medium">{documents[index - 1].title}</span>
                    </Link>
                  ) : (
                    <Link
                      to="/docs"
                      className="rounded-xl border border-zinc-200 p-4 hover:border-emerald-300"
                    >
                      <span className="mb-2 block text-xs text-zinc-400">Back to</span>
                      <span className="text-sm font-medium">Documentation overview</span>
                    </Link>
                  )}
                  {index < documents.length - 1 && (
                    <Link
                      to={`/docs/${documents[index + 1].slug}`}
                      className="rounded-xl border border-zinc-200 p-4 hover:border-emerald-300"
                    >
                      <span className="mb-2 flex items-center gap-1 text-xs text-zinc-400">
                        Next
                        <ArrowRight size={12} />
                      </span>
                      <span className="text-sm font-medium">{documents[index + 1].title}</span>
                    </Link>
                  )}
                </nav>
                <p className="mt-8 text-xs leading-6 text-zinc-400">
                  Found something unclear?{' '}
                  <a
                    href="https://github.com/Rahul-pamula/gitpick/issues/new/choose"
                    className="text-zinc-500 underline underline-offset-2"
                  >
                    Report a documentation issue
                  </a>
                  .
                </p>
              </article>
              {headings.length > 0 && (
                <aside className="hidden w-44 shrink-0 xl:block">
                  <div className="sticky top-28">
                    <h2 className="mb-4 text-xs font-semibold">On this page</h2>
                    {tableOfContents}
                    <a
                      className="mt-7 flex items-center gap-1 border-t border-zinc-200 pt-5 text-xs text-zinc-400 hover:text-emerald-700"
                      href={`https://github.com/Rahul-pamula/gitpick/blob/main/docs/${current.file}`}
                    >
                      <FileText size={13} />
                      View Markdown source
                    </a>
                  </div>
                </aside>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-xl py-16">
              <span className="text-sm font-medium text-emerald-700">Documentation</span>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight">Page not found</h1>
              <p className="mt-4 leading-7 text-zinc-500">
                This link may have moved. Search the documentation or choose a topic from the
                overview.
              </p>
              <Link
                to="/docs"
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-emerald-700"
              >
                Documentation overview <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
