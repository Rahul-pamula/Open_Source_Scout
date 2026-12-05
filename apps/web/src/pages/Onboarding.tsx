import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ArrowRight, Check, UserCircle, Code2 } from 'lucide-react';
import { Brand } from '../components/Brand';
import { Skills } from './onboarding/Skills';

export function Onboarding() {
  const { session, refreshProfile } = useAuth();
  const oauthHandle =
    (session?.user?.user_metadata?.user_name as string | undefined) ||
    (session?.user?.user_metadata?.preferred_username as string | undefined) ||
    '';
  const [step, setStep] = useState(1);
  const [bio, setBio] = useState('');
  const [githubHandle, setGithubHandle] = useState(oauthHandle);
  const [error, setError] = useState<string | null>(null);
  const effectiveHandle = (githubHandle || oauthHandle).trim();

  function next(event: React.FormEvent) {
    event.preventDefault();
    if (!effectiveHandle) {
      setError('Enter your GitHub handle to continue.');
      return;
    }
    if (!bio.trim()) {
      setError('Add a short introduction to continue.');
      return;
    }
    setError(null);
    setStep(2);
  }

  if (!session) return null;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-4 py-8 sm:py-12">
      <header className="mb-6 flex items-center justify-between gap-4">
        <Brand />
        <Link to="/docs" className="rounded-lg px-2 py-1 text-sm text-zinc-500 hover:text-zinc-900">
          User guide
        </Link>
      </header>
      <section
        className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-8"
        aria-label="Set up your profile"
      >
        <ol
          aria-label="Setup progress"
          className="mb-6 grid grid-cols-2 gap-3 border-b border-zinc-100 pb-5"
        >
          {[
            { label: 'Your profile', icon: UserCircle },
            { label: 'Skills & interests', icon: Code2 },
          ].map(({ label, icon: Icon }, index) => (
            <li
              key={label}
              aria-current={step === index + 1 ? 'step' : undefined}
              className={`flex items-center gap-2.5 text-sm ${step >= index + 1 ? 'text-zinc-900' : 'text-zinc-500'}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${step >= index + 1 ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-400'}`}
              >
                {step > index + 1 ? <Check size={18} /> : <Icon size={18} />}
              </span>
              <span className="font-medium">{label}</span>
            </li>
          ))}
        </ol>
        {step === 1 && (
          <form onSubmit={next} className="space-y-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                Welcome to GitPick
              </h1>
              <p className="mt-2 text-sm leading-6 text-zinc-500">
                Start with a short introduction, then choose your skills. You can change these in
                Settings anytime.
              </p>
            </div>
            {oauthHandle ? (
              <p className="rounded-lg border border-emerald-100 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
                Signed in as <strong>@{oauthHandle}</strong>
              </p>
            ) : (
              <div className="space-y-2">
                <label htmlFor="github-handle" className="block text-sm font-medium text-zinc-700">
                  GitHub handle
                </label>
                <input
                  id="github-handle"
                  type="text"
                  value={githubHandle}
                  onChange={(event) => setGithubHandle(event.target.value)}
                  placeholder="username"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:outline-emerald-600"
                />
              </div>
            )}
            <div className="space-y-2">
              <label htmlFor="bio-input" className="block text-sm font-medium text-zinc-700">
                Developer bio
              </label>
              <textarea
                id="bio-input"
                rows={4}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? 'bio-error' : undefined}
                placeholder="e.g. Frontend developer working with React and TypeScript."
                className="w-full resize-y rounded-lg border border-zinc-300 px-3.5 py-3 text-sm leading-6 text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>
            {error && (
              <p
                id="bio-error"
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}
            <div className="flex justify-end border-t border-zinc-100 pt-4">
              <button
                id="bio-continue"
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                Continue <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}
        {/* Keep selections when returning to edit the introduction. */}
        <div hidden={step !== 2}>
          <Skills
            bio={bio.trim()}
            githubHandle={effectiveHandle}
            onBack={() => setStep(1)}
            onComplete={refreshProfile}
          />
        </div>
      </section>
      <p className="mt-5 text-center text-xs leading-5 text-zinc-500">
        Setup saves your preferences. It does not post anything on GitHub.
      </p>
    </main>
  );
}
