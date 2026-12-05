import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  Server,
  GitBranch,
  Database,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { setSupabaseConfig, hasSupabaseConfig } from '../services/supabase';

export function Connect() {
  const { signInWithGithub } = useAuth();
  const [searchParams] = useSearchParams();
  const isByobMode = searchParams.get('mode') === 'byob';

  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setError(null);
    try {
      await signInWithGithub();
    } catch {
      setError('GitHub sign-in could not start. Please check your connection and try again.');
      setSigningIn(false);
    }
  };

  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [showByob, setShowByob] = useState(isByobMode);
  const isConfigured = hasSupabaseConfig();

  const handleConnect = () => {
    const trimmedUrl = url.trim();
    const trimmedKey = key.trim();

    setError(null);
    try {
      setSupabaseConfig(trimmedUrl, trimmedKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your backend configuration.');
      return;
    }
    // Reload to re-initialize the singleton supabase client and React contexts
    window.location.reload();
  };

  const showConnectForm = !isConfigured || isByobMode;

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-4 font-sans">
      <div className="max-w-md w-full">
        <div className="mb-8 text-center">
          {error && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </p>
          )}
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
                  src={`${import.meta.env.BASE_URL}favicon.png`}
                  alt="GitPick"
                  className="w-10 h-10 rounded-lg shadow-sm"
                />
              </Link>
              <h1 className="text-3xl font-black text-zinc-900 tracking-tight">
                Sign in to GitPick
              </h1>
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
                <strong>What is BYOB?</strong> GitPick uses a "Bring Your Own Backend" architecture.
                Use your own Supabase project for your data and API execution, or return to
                GitPick’s hosted sign-in.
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
              <div className="mt-4 pt-4 border-t border-zinc-100 flex items-center justify-between text-xs">
                <Link
                  to="/setup"
                  className="text-emerald-700 hover:text-emerald-800 font-semibold inline-flex items-center gap-1"
                >
                  Step-by-step setup guide
                  <ArrowRight size={12} />
                </Link>
                {isConfigured && (
                  <Link to="/signin" className="text-zinc-500 hover:text-zinc-800 font-medium">
                    Back to Sign in
                  </Link>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-zinc-200 p-6 shadow-sm text-center">
            <div className="inline-flex bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold mb-6 items-center">
              <span className="w-2 h-2 bg-emerald-500 rounded-full mr-2 animate-pulse"></span>
              Ready to Sign In
            </div>

            <div className="mb-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-left">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 mb-1.5">
                <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                Privacy & GitHub Permissions
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                GitPick requests <code className="font-mono text-[11px]">public_repo</code> access{' '}
                <strong>only</strong> to comment on public issues you choose to claim. GitPick uses
                this permission for public issue comments. GitHub’s public_repo scope also permits
                other public-repository actions; only grant access if you are comfortable with that
                scope.
              </p>
              <label className="mt-3 flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span className="text-xs text-zinc-700 font-medium">
                  I agree to grant <code className="font-mono text-[11px]">public_repo</code>{' '}
                  commenting access and accept the data privacy terms.
                </span>
              </label>
            </div>

            <button
              onClick={handleSignIn}
              disabled={!consentAccepted || signingIn}
              className="w-full flex items-center justify-center bg-[#24292F] text-white font-bold py-3 px-4 rounded hover:bg-[#24292F]/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <GitBranch className="mr-2 h-5 w-5" />
              {signingIn ? 'Opening GitHub…' : 'Sign in with GitHub'}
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
