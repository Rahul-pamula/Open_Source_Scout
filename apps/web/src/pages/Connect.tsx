import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Server, GitBranch, Database, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { setSupabaseConfig, hasSupabaseConfig, getSupabaseConfig } from '../services/supabase';

export function Connect() {
  const { signInWithGithub } = useAuth();
  const [searchParams] = useSearchParams();
  const isByobMode = searchParams.get('mode') === 'byob';

  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [showByob, setShowByob] = useState(isByobMode);
  const isConfigured = hasSupabaseConfig();
  const stored = getSupabaseConfig();

  const buildAuthorizeUrl = (projectUrl: string) => {
    const redirect = encodeURIComponent(`${window.location.origin}${import.meta.env.BASE_URL}`);
    const base = projectUrl.replace(/\/$/, '');
    return `${base}/auth/v1/authorize?provider=github&redirect_to=${redirect}`;
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      alert('Copied to clipboard');
    } catch (err) {
      void err;
      alert('Unable to copy — please copy manually');
    }
  };

  const handleConnect = () => {
    const trimmedUrl = url.trim();
    const trimmedKey = key.trim();

    if (!trimmedUrl || !trimmedKey) return alert('Please provide both URL and Key.');

    setSupabaseConfig(trimmedUrl, trimmedKey);
    // Reload to re-initialize the singleton supabase client and React contexts
    window.location.reload();
  };

  const showConnectForm = !isConfigured || isByobMode;

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-4 font-sans">
      <div className="max-w-md w-full">
        <div className="mb-8 text-center">
          {showConnectForm ? (
            <>
              <Server className="h-10 w-10 text-zinc-900 mx-auto mb-3" />
              <h1 className="text-3xl font-black text-zinc-900 tracking-tight">
                Connect Your Backend
              </h1>
              <p className="text-zinc-600 mt-2 text-sm">
                Link your personal Supabase project (BYOB).
              </p>
            </>
          ) : (
            <>
              <Link to="/" className="inline-flex items-center gap-2 mb-4">
                <img
                  src={`${import.meta.env.BASE_URL}logo.jpg`}
                  alt="Open Source Scout"
                  className="w-10 h-10 rounded-lg shadow-sm"
                />
              </Link>
              <h1 className="text-3xl font-black text-zinc-900 tracking-tight">Sign in to Scout</h1>
              <p className="text-zinc-600 mt-2 text-sm">
                Discover uncontested GitHub issues and track your PRs.
              </p>
            </>
          )}
        </div>

        {showConnectForm ? (
          <div className="bg-white border border-zinc-200 p-6 shadow-sm">
            <div className="mb-6">
              <h3 className="font-bold text-zinc-900 flex items-center mb-1">
                <Database size={16} className="mr-2 text-emerald-600" />
                Supabase Connection
              </h3>
              <p className="text-xs text-zinc-500 mt-2">
                <strong>What is BYOB?</strong> Open Source Scout uses a "Bring Your Own Backend"
                architecture. There are no central servers. You own 100% of your data and API
                execution. You must provide your own Supabase project to use Scout.
              </p>
              <p className="text-xs text-zinc-500 mt-2">
                <strong>Where to find these:</strong> Go to your Supabase Project Settings → API.
                These are your public routing keys. They are safely stored only in your browser's
                localStorage and are used to connect the frontend to your database and edge
                functions.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-900 mb-1">Project URL</label>
                <input
                  type="text"
                  className="w-full border border-zinc-200 rounded p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                  placeholder="https://xyz.supabase.co"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-900 mb-1">
                  Anon Key (Public)
                </label>
                <input
                  type="password"
                  className="w-full border border-zinc-200 rounded p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR..."
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
              </div>
              <button
                onClick={handleConnect}
                className="w-full bg-zinc-900 text-white font-bold py-2.5 px-4 border border-zinc-900 shadow-[3px_3px_0px_#27272a] hover:-translate-y-px hover:shadow-[4px_4px_0px_#27272a] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all mt-4"
              >
                Connect to Database
              </button>
              <div className="mt-4 border-t pt-4 text-sm text-zinc-600">
                <div className="mb-2 font-bold text-zinc-900">Connection helper</div>
                <div className="mb-2">
                  Current project:{' '}
                  <span className="font-mono text-xs">{stored?.url ?? 'Not set'}</span>
                </div>
                <div className="mb-3">
                  Anon key:{' '}
                  <span className="font-mono text-xs">
                    {stored?.key ? stored.key.replace(/(.{6}).+(.{4})/, '$1…$2') : 'Not set'}
                  </span>
                </div>
                {stored?.url ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => window.open(buildAuthorizeUrl(stored.url), '_blank')}
                      className="px-3 py-1 bg-emerald-600 text-white rounded text-sm"
                      title="Test the OAuth connection"
                    >
                      Open Test OAuth
                    </button>
                    <button
                      onClick={() => copyToClipboard(buildAuthorizeUrl(stored.url))}
                      className="px-3 py-1 bg-zinc-100 border text-zinc-800 rounded text-sm"
                      title="Copy the connection URL to test manually"
                    >
                      Copy Test URL
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-500">
                    Set your Project URL & Anon Key above, then click Connect to enable the test
                    links.
                  </div>
                )}
                <div className="mt-3 text-xs text-zinc-500">
                  <p>
                    <strong>How the test URL works:</strong> This URL directs your browser to your
                    Supabase Auth instance, which then redirects to GitHub for authentication.
                  </p>
                  <p className="mt-1">
                    <strong>Reminder:</strong> Enable GitHub under Supabase → Authentication →
                    Providers and add the GitHub Client ID/Secret before testing.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-zinc-200 p-6 shadow-sm text-center">
            <div className="inline-flex bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold mb-6 items-center">
              <span className="w-2 h-2 bg-emerald-500 rounded-full mr-2 animate-pulse"></span>
              Ready to Sign In
            </div>

            <button
              onClick={signInWithGithub}
              className="w-full flex items-center justify-center bg-[#24292F] text-white font-bold py-3 px-4 rounded hover:bg-[#24292F]/90 transition-colors"
            >
              <GitBranch className="mr-2 h-5 w-5" />
              Sign in with GitHub
            </button>

            <p className="text-xs text-zinc-500 mt-4">
              Uses GitHub OAuth with strict Row Level Security—your data stays scoped to your
              account.
            </p>

            <div className="mt-6 pt-4 border-t border-zinc-100 text-left">
              <button
                type="button"
                onClick={() => setShowByob((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-zinc-500 hover:text-zinc-800 transition-colors"
              >
                <span>Advanced: Bring Your Own Backend (BYOB)</span>
                {showByob ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {showByob && (
                <div className="mt-4 space-y-3">
                  <Link
                    to="/setup"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    New to BYOB? Follow the step-by-step setup guide
                    <ArrowRight size={12} />
                  </Link>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Supabase Project URL
                    </label>
                    <input
                      type="text"
                      className="w-full border border-zinc-200 rounded p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                      placeholder="https://xyz.supabase.co"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Anon Key (Public)
                    </label>
                    <input
                      type="password"
                      className="w-full border border-zinc-200 rounded p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                      placeholder="eyJhbGciOiJIUzI1NiIsInR..."
                      value={key}
                      onChange={(e) => setKey(e.target.value)}
                    />
                  </div>
                  <button
                    onClick={handleConnect}
                    className="w-full bg-zinc-900 text-white font-bold py-2 px-3 rounded text-xs hover:bg-zinc-800 transition-colors"
                  >
                    Connect Custom Supabase
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
