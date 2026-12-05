import { Component, type ReactNode } from 'react';

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 p-6">
        <div
          role="alert"
          className="max-w-md rounded-xl border border-zinc-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-semibold text-zinc-900">Something interrupted this page</h1>
          <p className="mt-3 text-sm leading-6 text-zinc-600">
            Reload to try again. Your saved contributions are still in your account.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Reload page
          </button>
        </div>
      </main>
    );
  }
}
