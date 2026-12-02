import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { ArrowRight, UserCircle, Code2, Rocket } from 'lucide-react';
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

  const handleNextStep = () => {
    if (step === 1) {
      if (!effectiveHandle) {
        setError('Please enter your GitHub handle.');
        return;
      }
      if (!bio.trim()) {
        setError('Please tell us a bit about yourself.');
        return;
      }
      if (!githubHandle && oauthHandle) {
        setGithubHandle(oauthHandle);
      }
    }
    setError(null);
    setStep(step + 1);
  };

  const handleComplete = async () => {
    await refreshProfile();
    setStep(3);
  };

  if (!session) return null;

  return (
    <div className="max-w-3xl mx-auto flex flex-col items-center justify-center min-h-screen py-4 px-4">
      <div className="w-full bg-white border-2 border-zinc-900 shadow-[6px_6px_0px_#18181b] p-5 sm:p-7">
        {/* Progress indicator */}
        <div className="flex justify-between items-center mb-5 border-b border-zinc-100 pb-4">
          <div
            className={`flex flex-col items-center gap-2 ${step >= 1 ? 'text-zinc-900' : 'text-zinc-300'}`}
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${step >= 1 ? 'border-zinc-900 bg-emerald-300' : 'border-zinc-300'}`}
            >
              <UserCircle size={20} />
            </div>
            <span className="font-mono text-xs font-bold uppercase tracking-wider">Profile</span>
          </div>

          <div className={`flex-1 h-0.5 mx-4 ${step >= 2 ? 'bg-zinc-900' : 'bg-zinc-100'}`}></div>

          <div
            className={`flex flex-col items-center gap-2 ${step >= 2 ? 'text-zinc-900' : 'text-zinc-300'}`}
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${step >= 2 ? 'border-zinc-900 bg-emerald-300' : 'border-zinc-300'}`}
            >
              <Code2 size={20} />
            </div>
            <span className="font-mono text-xs font-bold uppercase tracking-wider">Skills</span>
          </div>

          <div className={`flex-1 h-0.5 mx-4 ${step >= 3 ? 'bg-zinc-900' : 'bg-zinc-100'}`}></div>

          <div
            className={`flex flex-col items-center gap-2 ${step >= 3 ? 'text-zinc-900' : 'text-zinc-300'}`}
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${step >= 3 ? 'border-zinc-900 bg-emerald-300' : 'border-zinc-300'}`}
            >
              <Rocket size={20} />
            </div>
            <span className="font-mono text-xs font-bold uppercase tracking-wider">Ready</span>
          </div>
        </div>

        {/* Step 1: Bio */}
        {step === 1 && (
          <div className="flex flex-col gap-6">
            <div>
              <h1 className="text-3xl font-bold tracking-tight mb-2">Tell us about yourself</h1>
              <p className="text-zinc-500 font-mono text-sm">
                Add a short developer bio. Scout uses this to match issues and generate
                context-aware comments.
              </p>
            </div>

            {error && (
              <div
                id="bio-error"
                role="alert"
                className="bg-red-50 border border-red-200 text-red-600 p-3 font-mono text-sm"
              >
                [ERROR] {error}
              </div>
            )}

            {oauthHandle ? (
              <div className="flex items-center gap-2 rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-mono text-emerald-800">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Signed in as <strong>@{oauthHandle}</strong>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label htmlFor="github-handle" className="text-sm font-bold text-zinc-900">
                  GitHub Handle
                </label>
                <div className="flex items-center">
                  <span className="bg-zinc-100 border-2 border-r-0 border-zinc-200 p-3 text-zinc-500 font-mono text-sm">
                    @
                  </span>
                  <input
                    id="github-handle"
                    type="text"
                    className="flex-1 border-2 border-zinc-200 p-3 font-mono text-sm focus:border-zinc-900 focus:ring-0 outline-none transition-colors"
                    placeholder="username"
                    value={githubHandle}
                    onChange={(e) => setGithubHandle(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <label htmlFor="bio-input" className="text-sm font-bold text-zinc-900">
                Developer Bio
              </label>
              <textarea
                id="bio-input"
                className="w-full border-2 border-zinc-200 p-4 min-h-[120px] font-mono text-sm focus:border-zinc-900 focus:ring-0 outline-none transition-colors resize-y"
                placeholder="e.g. I am a frontend developer specializing in React and UI/UX."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <button
              id="bio-continue"
              onClick={handleNextStep}
              className="self-end bg-zinc-900 text-white font-bold py-3 px-8 shadow-[4px_4px_0px_#10b981] border-2 border-zinc-900 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#10b981] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all flex items-center"
            >
              Continue <ArrowRight size={18} className="ml-2" />
            </button>
          </div>
        )}

        {/* Step 2: Skills (new component) */}
        {step === 2 && (
          <Skills
            bio={bio}
            githubHandle={githubHandle}
            onBack={() => setStep(1)}
            onComplete={handleComplete}
          />
        )}

        {/* Step 3: Done */}
        {step === 3 && (
          <div className="flex flex-col items-center gap-4 py-8 text-center">
            <Rocket size={40} className="text-emerald-500" />
            <h1 className="text-3xl font-bold tracking-tight">You are ready.</h1>
            <p className="text-zinc-500 font-mono text-sm">Redirecting to Issue Scanner...</p>
          </div>
        )}
      </div>
    </div>
  );
}
