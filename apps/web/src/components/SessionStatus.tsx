import { Link } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';

export function SessionLoading() {
  return (
    <div
      role="status"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-zinc-50 text-zinc-600"
    >
      <Loader2 className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
      <p className="text-sm">Getting your workspace ready…</p>
    </div>
  );
}

export function SessionError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 p-6">
      <div className="max-w-md rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-zinc-900">Let’s get you back in</h1>
        <p role="alert" className="mt-3 text-sm leading-6 text-zinc-600">
          {message}
        </p>
        <div className="mt-6 flex items-center gap-4">
          {onRetry && (
            <button
              onClick={onRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <RefreshCw size={16} />
              Try again
            </button>
          )}
          <Link
            to="/signin"
            className="text-sm font-semibold text-zinc-700 underline underline-offset-4"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
