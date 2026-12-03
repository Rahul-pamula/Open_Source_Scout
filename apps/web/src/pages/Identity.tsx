import { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  Loader2,
  ArrowRight,
  ShieldCheck,
  Database,
  GitMerge,
  Award,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import type { ExperienceLevel } from '../types/user';
import {
  getDiscoveryPreferences,
  saveDiscoveryPreferences,
  type DiscoveryFocusMode,
} from '../utils/discoveryPreferences';

const SKILL_CATEGORIES: Record<string, string[]> = {
  Languages: [
    'TypeScript',
    'JavaScript',
    'Python',
    'Go',
    'Rust',
    'Java',
    'C++',
    'Ruby',
    'PHP',
    'Swift',
    'Kotlin',
  ],
  Frameworks: [
    'React',
    'Next.js',
    'Vue',
    'FastAPI',
    'Django',
    'Express',
    'NestJS',
    'Spring',
    'Svelte',
  ],
  Domains: ['AI/ML', 'DevTools', 'CLI', 'Web3', 'Databases', 'Security', 'Cloud'],
};

export function Identity() {
  const { user, userProfile, refreshProfile, updateExperienceLevel } = useAuth();

  const oauthHandle =
    (user?.user_metadata?.user_name as string | undefined) ||
    (user?.user_metadata?.preferred_username as string | undefined) ||
    '';

  // Local state for editing
  const [bio, setBio] = useState('');
  const [githubHandle, setGithubHandle] = useState(oauthHandle);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Beginner');
  const [customSkill, setCustomSkill] = useState('');
  const [discoveryFocus, setDiscoveryFocus] = useState<DiscoveryFocusMode>(
    () => getDiscoveryPreferences().focusMode,
  );
  const [minStars, setMinStars] = useState<number>(() => getDiscoveryPreferences().minStars);
  const [customOrgsText, setCustomOrgsText] = useState<string>(() =>
    getDiscoveryPreferences().customOrgs.join(', '),
  );

  // Custom Comment State
  const [customCommentEnabled, setCustomCommentEnabled] = useState(false);
  const [customCommentText, setCustomCommentText] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const byobUrl = localStorage.getItem('OSS_SUPABASE_URL')?.trim();
  const displayBackend = byobUrl ? byobUrl : 'Managed Cloud (RLS Protected)';

  useEffect(() => {
    if (userProfile) {
      setBio(userProfile.bio || '');
      setGithubHandle(oauthHandle || userProfile.github_handle || '');
      setSelectedSkills(userProfile.skills || []);
      setExperienceLevel(userProfile.experience_level || 'Beginner');
      setCustomCommentEnabled(userProfile.custom_comment_enabled || false);
      setCustomCommentText(userProfile.custom_comment_text || '');
    }
  }, [userProfile, oauthHandle]);

  const toggleSkill = (skill: string) => {
    const exists = selectedSkills.some((s) => s.toLowerCase() === skill.toLowerCase());
    if (exists) {
      setSelectedSkills((prev) => prev.filter((s) => s.toLowerCase() !== skill.toLowerCase()));
    } else {
      setSelectedSkills((prev) => [...prev, skill]);
    }
  };

  const handleAddCustom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const normalized = customSkill.trim().toLowerCase();
    if (!normalized) return;
    if (!selectedSkills.includes(normalized)) {
      setSelectedSkills((prev) => [...prev, normalized]);
    }
    setCustomSkill('');
  };

  const handleSave = async () => {
    if (!user) return;
    setIsSaving(true);
    setSaveSuccess(false);
    setErrorMessage(null);

    try {
      const verifiedHandle = oauthHandle || githubHandle;
      const { error } = await supabase.from('users').upsert({
        id: user.id,
        bio,
        github_handle: verifiedHandle,
        skills: selectedSkills,
        experience_level: experienceLevel,
        custom_comment_enabled: customCommentEnabled,
        custom_comment_text: customCommentText,
      });

      if (error) throw error;

      const parsedOrgs = customOrgsText
        .split(',')
        .map((s) => s.trim().replace(/^@/, ''))
        .filter(Boolean);
      saveDiscoveryPreferences({
        focusMode: discoveryFocus,
        minStars,
        customOrgs: parsedOrgs,
      });
      // Invalidate cached discovery scan so Mission Control re-scans with updated profile/preferences
      sessionStorage.removeItem('scout_discovered_issues');
      sessionStorage.removeItem('scout_last_scan_time');

      await updateExperienceLevel(experienceLevel);
      await refreshProfile();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update profile settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-4 border-b border-zinc-200 pb-3">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Profile &amp; Settings</h1>
        <p className="text-zinc-500 font-mono text-xs mt-0.5">
          Manage your Scout profile, engagement strategy, and connections.
        </p>
      </div>

      <div className="flex flex-col gap-8">
        {/* Profile Section (Fits cleanly in 1 screen) */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-900 font-mono">
              Profile
            </h2>
            <div
              className={`px-2 py-0.5 text-[11px] font-mono font-bold uppercase tracking-wide border flex items-center gap-1.5 ${
                experienceLevel === 'Senior'
                  ? 'bg-purple-50 text-purple-800 border-purple-400'
                  : experienceLevel === 'Intermediate'
                    ? 'bg-blue-50 text-blue-800 border-blue-400'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-400'
              }`}
            >
              <Award className="w-3 h-3" />
              <span>{experienceLevel} Tier</span>
            </div>
          </div>
          <div className="bg-white border-2 border-zinc-200 p-5 shadow-sm">
            <div className="flex flex-col gap-4">
              {/* Row 1: Verified Handle + Developer Bio side-by-side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900">GitHub Handle</label>
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5">
                      Verified OAuth
                    </span>
                  </div>
                  <div className="flex items-center">
                    <span className="bg-zinc-100 border-2 border-r-0 border-zinc-200 px-2.5 py-1.5 text-zinc-500 font-mono text-xs">
                      @
                    </span>
                    <input
                      type="text"
                      readOnly
                      className="flex-1 border-2 border-zinc-200 bg-zinc-50 text-zinc-700 px-2.5 py-1.5 font-mono text-xs outline-none cursor-not-allowed"
                      value={oauthHandle || githubHandle}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-zinc-900">Developer Bio</label>
                  <textarea
                    rows={1}
                    className="w-full border-2 border-zinc-200 px-2.5 py-1.5 min-h-[38px] max-h-[84px] font-mono text-xs focus:border-zinc-900 focus:ring-0 outline-none transition-colors resize-y"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </div>
              </div>

              {/* Row 2: Experience Level */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-zinc-700" />
                    Experience Level
                  </label>
                  <span
                    className="text-[11px] font-mono text-zinc-400 flex items-center gap-1 cursor-help hover:text-zinc-600 transition-colors"
                    title="Calibrates discovery search: Beginners receive good-first-issues, Intermediates receive help-wanted/feature/bug issues, and Seniors receive unrestricted core issues."
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>How Scout uses this</span>
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'Beginner' as const,
                      label: 'Beginner',
                      desc: 'Good first issues & documentation.',
                    },
                    {
                      id: 'Intermediate' as const,
                      label: 'Intermediate',
                      desc: 'Help-wanted, features & bug fixes.',
                    },
                    {
                      id: 'Senior' as const,
                      label: 'Senior',
                      desc: 'Core architecture & performance.',
                    },
                  ].map((lvl) => {
                    const active = experienceLevel === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setExperienceLevel(lvl.id)}
                        className={`text-left px-3 py-2 border-2 transition-all font-mono ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900 shadow-[3px_3px_0px_#18181b]'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-900'
                        }`}
                      >
                        <div className="font-bold text-xs">{lvl.label}</div>
                        <div
                          className={`text-[11px] leading-snug mt-0.5 ${active ? 'text-zinc-300' : 'text-zinc-500'}`}
                        >
                          {lvl.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 3: Skills & Technologies */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-zinc-900">
                    Skills &amp; Technologies ({selectedSkills.length} selected)
                  </label>
                  {selectedSkills.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSkills([])}
                      className="text-[11px] font-mono text-zinc-500 hover:text-rose-600 transition-colors"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {/* Categorized presets (no redundant duplicate box above) */}
                <div className="flex flex-col gap-2">
                  {Object.entries(SKILL_CATEGORIES).map(([category, skills]) => (
                    <div key={category} className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-zinc-400 w-24 shrink-0">
                        {category}
                      </span>
                      {skills.map((skill) => {
                        const isSelected = selectedSkills.some(
                          (s) => s.toLowerCase() === skill.toLowerCase(),
                        );
                        return (
                          <button
                            key={skill}
                            type="button"
                            onClick={() => toggleSkill(skill)}
                            className={`px-2.5 py-1 font-mono text-xs border transition-colors ${
                              isSelected
                                ? 'bg-zinc-900 text-white border-zinc-900'
                                : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-900 hover:text-zinc-900'
                            }`}
                          >
                            {skill}
                          </button>
                        );
                      })}
                    </div>
                  ))}

                  {/* Custom (non-preset) skills row */}
                  {(() => {
                    const presetSet = new Set(
                      Object.values(SKILL_CATEGORIES)
                        .flat()
                        .map((s) => s.toLowerCase()),
                    );
                    const customAdded = selectedSkills.filter(
                      (s) => !presetSet.has(s.toLowerCase()),
                    );
                    if (customAdded.length === 0) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-zinc-400 w-24 shrink-0">
                          Custom
                        </span>
                        {customAdded.map((skill) => (
                          <button
                            key={skill}
                            type="button"
                            onClick={() => toggleSkill(skill)}
                            className="px-2.5 py-1 font-mono text-xs border bg-emerald-600 text-white border-emerald-700 flex items-center gap-1 hover:bg-rose-700 hover:border-rose-700 transition-colors"
                            title="Click to remove"
                          >
                            <span>{skill}</span>
                            <span className="text-emerald-200 hover:text-white">&times;</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Custom skill adder + Save Profile in same bottom row */}
                <div className="pt-2.5 mt-1 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <form onSubmit={handleAddCustom} className="flex gap-1.5 items-center">
                    <input
                      type="text"
                      className="border-2 border-zinc-200 px-2.5 py-1 font-mono text-xs focus:border-zinc-900 focus:ring-0 outline-none transition-colors w-48 sm:w-56"
                      placeholder="Add custom skill..."
                      value={customSkill}
                      onChange={(e) => setCustomSkill(e.target.value)}
                    />
                    <button
                      type="submit"
                      disabled={!customSkill.trim()}
                      className="bg-zinc-100 text-zinc-900 font-bold px-3 py-1 border-2 border-zinc-200 hover:border-zinc-900 hover:bg-white disabled:opacity-50 transition-colors font-mono text-xs"
                    >
                      + Add
                    </button>
                  </form>

                  <button
                    onClick={handleSave}
                    disabled={isSaving || saveSuccess}
                    className={`px-5 py-1.5 text-sm font-bold flex items-center justify-center transition-all border-2 ${
                      saveSuccess
                        ? 'bg-emerald-500 text-white border-emerald-500 shadow-[3px_3px_0px_#064e3b]'
                        : 'bg-zinc-900 text-white border-zinc-900 shadow-[3px_3px_0px_#18181b] hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#18181b] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none'
                    } disabled:opacity-50`}
                  >
                    {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
                    {saveSuccess ? 'Saved' : 'Save Profile'}
                    {!isSaving && !saveSuccess && <ArrowRight className="w-3.5 h-3.5 ml-1.5" />}
                  </button>
                </div>

                {saveSuccess && (
                  <div className="p-2 bg-emerald-50 border border-emerald-500 text-emerald-800 font-mono text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>Profile and engagement strategy saved successfully.</span>
                  </div>
                )}
                {errorMessage && (
                  <div className="p-2 bg-rose-50 border border-rose-500 text-rose-800 font-mono text-xs flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Engagement Strategy Section (Below fold on scroll) */}
        <section>
          <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-900 mb-4 font-mono">
            Engagement Strategy
          </h2>
          <div className="bg-white border-2 border-zinc-200 p-6 shadow-sm flex flex-col gap-6">
            {/* Repo & Discovery Strategy */}
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="font-bold text-sm text-zinc-900">Repo Search Preference</h3>
                <p className="text-zinc-500 font-mono text-xs mt-0.5">
                  Choose what type of repositories Scout searches when scanning GitHub for issues.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'balanced' as const,
                    label: 'Active Repos (100+ ★)',
                    desc: 'Well-maintained everyday repos where maintainers review PRs quickly.',
                    stars: 100,
                  },
                  {
                    id: 'global' as const,
                    label: 'Popular & Top Orgs (500+ ★)',
                    desc: 'High-star projects and major organizations for strong resume signal.',
                    stars: 500,
                  },
                  {
                    id: 'all' as const,
                    label: 'All Fresh Issues',
                    desc: 'Search every open, unassigned issue across GitHub matching your languages.',
                    stars: 0,
                  },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setDiscoveryFocus(mode.id);
                      setMinStars(mode.stars);
                    }}
                    className={`p-3 border-2 text-left transition-all ${
                      discoveryFocus === mode.id
                        ? 'border-zinc-900 bg-zinc-900 text-white shadow-[3px_3px_0px_#18181b]'
                        : 'border-zinc-200 hover:border-zinc-400 text-zinc-900'
                    }`}
                  >
                    <div className="font-mono text-xs font-bold">{mode.label}</div>
                    <div
                      className={`text-xs font-mono mt-1 leading-relaxed ${discoveryFocus === mode.id ? 'text-zinc-300' : 'text-zinc-500'}`}
                    >
                      {mode.desc}
                    </div>
                  </button>
                ))}
              </div>

              {discoveryFocus === 'global' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
                  <div>
                    <label className="block text-xs font-mono font-bold text-zinc-700 mb-1">
                      Minimum Stars
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={minStars}
                      onChange={(e) => setMinStars(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full border-2 border-zinc-200 p-2 font-mono text-xs focus:border-zinc-900 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono font-bold text-zinc-700 mb-1">
                      Target GitHub Orgs (comma-separated, optional)
                    </label>
                    <input
                      type="text"
                      placeholder="canonical, fastapi, pydantic"
                      value={customOrgsText}
                      onChange={(e) => setCustomOrgsText(e.target.value)}
                      className="w-full border-2 border-zinc-200 p-2 font-mono text-xs focus:border-zinc-900 outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="border-t-2 border-zinc-100 pt-5">
              <h3 className="font-bold text-sm text-zinc-900 mb-1">Issue Claim Comment</h3>
              <p className="text-zinc-600 font-mono text-xs leading-relaxed mb-4">
                Configure the comment Scout will post on GitHub when claiming an issue.
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <label className="flex items-start gap-3 cursor-pointer group">
                <div className="mt-1 flex items-center justify-center w-5 h-5 border-2 border-zinc-300 rounded-full group-hover:border-zinc-500 transition-colors">
                  {!customCommentEnabled && (
                    <div className="w-2.5 h-2.5 bg-zinc-900 rounded-full" />
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="font-bold text-zinc-900 text-sm">Use Default Comment</span>
                  <div className="mt-2 bg-zinc-50 border border-zinc-200 p-3 text-xs font-mono text-zinc-500 rounded">
                    Hey! I'm interested in working on this issue. Could you please assign it to me?
                  </div>
                </div>
                <input
                  type="radio"
                  className="hidden"
                  checked={!customCommentEnabled}
                  onChange={() => setCustomCommentEnabled(false)}
                />
              </label>

              <label className="flex items-start gap-3 cursor-pointer group">
                <div className="mt-1 flex items-center justify-center w-5 h-5 border-2 border-zinc-300 rounded-full group-hover:border-zinc-500 transition-colors">
                  {customCommentEnabled && <div className="w-2.5 h-2.5 bg-zinc-900 rounded-full" />}
                </div>
                <div className="flex flex-col w-full">
                  <span className="font-bold text-zinc-900 text-sm">Use Custom Comment</span>
                  <span className="text-zinc-500 text-xs font-mono mb-2">
                    Write your own static message to use for all automated claims.
                  </span>
                  {customCommentEnabled && (
                    <textarea
                      className="w-full border-2 border-zinc-200 p-3 min-h-[80px] font-mono text-sm focus:border-zinc-900 focus:ring-0 outline-none transition-colors resize-y mt-2"
                      placeholder="Hey, I'd love to take a stab at this..."
                      value={customCommentText}
                      onChange={(e) => setCustomCommentText(e.target.value)}
                      onClick={(e) => e.preventDefault()} // Prevent clicking textarea from toggling radio
                    />
                  )}
                </div>
                <input
                  type="radio"
                  className="hidden"
                  checked={customCommentEnabled}
                  onChange={() => setCustomCommentEnabled(true)}
                />
              </label>
            </div>

            <div className="pt-6 mt-2 border-t-2 border-zinc-100">
              <button
                onClick={handleSave}
                disabled={isSaving || saveSuccess}
                className={`px-6 py-2.5 font-bold flex items-center transition-all border-2 ${
                  saveSuccess
                    ? 'bg-emerald-500 text-white border-emerald-500 shadow-[4px_4px_0px_#064e3b]'
                    : 'bg-zinc-900 text-white border-zinc-900 shadow-[4px_4px_0px_#18181b] hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#18181b] active:translate-x-1 active:translate-y-1 active:shadow-none'
                } disabled:opacity-50`}
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {saveSuccess ? 'Saved' : 'Save Strategy'}
                {!isSaving && !saveSuccess && <ArrowRight className="w-4 h-4 ml-2" />}
              </button>
            </div>
          </div>
        </section>

        {/* Connections Section */}
        <section>
          <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-900 mb-4 font-mono">
            Connections
          </h2>
          <div className="bg-white border-2 border-zinc-200 p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between border-b-2 border-zinc-100 pb-4">
              <div className="flex items-center gap-3">
                <GitMerge className="text-zinc-400" size={20} />
                <span className="font-bold text-zinc-900">GitHub OAuth</span>
              </div>
              <span className="bg-emerald-100 text-emerald-800 border-2 border-emerald-200 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-widest">
                Connected
              </span>
            </div>
            <div className="flex items-center justify-between border-b-2 border-zinc-100 pb-4 pt-2">
              <div className="flex items-center gap-3">
                <Database className="text-zinc-400" size={20} />
                <div className="flex flex-col">
                  <span className="font-bold text-zinc-900">Supabase Instance</span>
                  <code className="text-[10px] text-zinc-500 font-mono mt-1">{displayBackend}</code>
                </div>
              </div>
              <span className="bg-emerald-100 text-emerald-800 border-2 border-emerald-200 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-widest">
                Connected
              </span>
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-3">
                <ShieldCheck className="text-zinc-400" size={20} />
                <span className="font-bold text-zinc-900">Edge Functions</span>
              </div>
              <span className="bg-emerald-100 text-emerald-800 border-2 border-emerald-200 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-widest">
                Operational
              </span>
            </div>
          </div>
        </section>

        {/* Security & Data Section */}
        <section>
          <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-900 mb-4 font-mono">
            Security & Data
          </h2>
          <div className="bg-zinc-50 border-2 border-zinc-200 p-6 text-sm text-zinc-600 font-mono leading-relaxed">
            <p className="mb-4">
              <strong className="text-zinc-900 font-bold uppercase">
                This Scout installation uses your own backend.
              </strong>
            </p>
            <ul className="list-disc list-inside flex flex-col gap-2">
              <li>Scout does not provide a central database for users.</li>
              <li>Your data lives exclusively in your personal Supabase project.</li>
              <li>Authentication is handled directly by your Supabase Auth instance.</li>
              <li>GitHub access is performed securely using your configured GitHub credentials.</li>
              <li>API secrets remain safely stored in your backend environment.</li>
              <li>The hosted frontend is simply an interface; it stores no sensitive data.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
