import { useState, useEffect, useRef } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  Loader2,
  ShieldCheck,
  Database,
  GitMerge,
  Award,
  AlertCircle,
  CheckCircle2,
  Check,
  Lock,
  Sparkles,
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
  Domains: ['AI/ML', 'DevTools', 'CLI', 'Web3', 'Databases', 'Security', 'Cloud'],
};

const PRESET_SKILL_SET = new Set(
  Object.values(SKILL_CATEGORIES)
    .flat()
    .map((s) => s.toLowerCase()),
);

export function Identity() {
  const { user, userProfile, refreshProfile } = useAuth();

  const oauthHandle =
    (user?.user_metadata?.user_name as string | undefined) ||
    (user?.user_metadata?.preferred_username as string | undefined) ||
    '';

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

  const [customCommentEnabled, setCustomCommentEnabled] = useState(false);
  const [customCommentText, setCustomCommentText] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [skillsError, setSkillsError] = useState(false);
  const skillsRef = useRef<HTMLDivElement>(null);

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
    setSkillsError(false);
    const exists = selectedSkills.some((s) => s.toLowerCase() === skill.toLowerCase());
    if (exists) {
      setSelectedSkills((prev) => prev.filter((s) => s.toLowerCase() !== skill.toLowerCase()));
    } else {
      setSelectedSkills((prev) => [...prev, skill]);
    }
  };

  const handleAddCustom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const normalized = customSkill.trim();
    if (!normalized) return;
    setSkillsError(false);
    if (!selectedSkills.some((s) => s.toLowerCase() === normalized.toLowerCase())) {
      setSelectedSkills((prev) => [...prev, normalized]);
    }
    setCustomSkill('');
  };

  const handleSave = async () => {
    if (!user) return;
    const skills = selectedSkills.map((skill) => skill.trim()).filter(Boolean);
    setErrorMessage(null);
    if (skills.length === 0) {
      setSkillsError(true);
      skillsRef.current?.focus();
      skillsRef.current?.scrollIntoView({ block: 'center' });
      return;
    }
    setSkillsError(false);
    setIsSaving(true);
    setSaveSuccess(false);
    setErrorMessage(null);

    try {
      const verifiedHandle = oauthHandle || githubHandle;
      const { error } = await supabase.from('users').upsert({
        id: user.id,
        bio,
        github_handle: verifiedHandle,
        skills,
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
      sessionStorage.removeItem('scout_discovered_issues');
      sessionStorage.removeItem('scout_last_scan_time');

      await refreshProfile();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update profile settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const customAddedSkills = selectedSkills.filter((s) => !PRESET_SKILL_SET.has(s.toLowerCase()));

  return (
    <div className="max-w-5xl mx-auto pb-14 font-sans">
      {/* Sticky Top Header with Single Unified Save Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-zinc-200">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Profile &amp; Settings
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                experienceLevel === 'Senior'
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : experienceLevel === 'Intermediate'
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              <Award className="w-3 h-3" />
              {experienceLevel}
            </span>
          </div>
          <p className="text-sm text-zinc-500 mt-0.5">
            Personalize your developer identity, skill matching, and GitHub issue strategy.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving || saveSuccess}
          className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm shrink-0 ${
            saveSuccess ? 'bg-emerald-600 text-white' : 'bg-zinc-900 hover:bg-zinc-800 text-white'
          } disabled:opacity-60`}
        >
          {isSaving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : saveSuccess ? (
            <Check className="w-4 h-4" />
          ) : null}
          {saveSuccess ? 'Saved' : isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {saveSuccess && (
        <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Changes saved. Mission Control will scan fresh issues on your next visit.</span>
        </div>
      )}

      {errorMessage && (
        <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex flex-col gap-8">
        {/* SECTION 1: PROFILE CARD (Fits cleanly in single laptop screen) */}
        <section className="bg-white border border-zinc-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/50">
            <div>
              <h2 className="text-base font-bold text-zinc-900">Developer Profile</h2>
              <p className="text-xs text-zinc-500">
                Your introduction and skills for finding relevant repositories.
              </p>
            </div>
            <span className="text-xs font-mono text-zinc-500">
              {selectedSkills.length} skill{selectedSkills.length === 1 ? '' : 's'} active
            </span>
          </div>

          <div className="p-6 flex flex-col gap-5">
            {/* Identity & Bio 2-Column Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-4 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-700">GitHub Handle</label>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <Lock className="w-2.5 h-2.5" />
                    Verified
                  </span>
                </div>
                <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-mono text-zinc-700">
                  <span className="text-zinc-400 mr-1">@</span>
                  <span className="truncate">{oauthHandle || githubHandle}</span>
                </div>
              </div>

              <div className="md:col-span-8 flex flex-col gap-1.5">
                <label htmlFor="profile-bio" className="text-xs font-semibold text-zinc-700">
                  Developer Bio
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  placeholder="e.g. Fullstack developer building Python, Flask, and AI/ML tools"
                  className="w-full rounded-lg border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>
            </div>

            {/* Experience Level */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-zinc-700">Experience Level</label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'Beginner' as const,
                    label: 'Beginner',
                    desc: 'Good first issues, docs & starter fixes.',
                  },
                  {
                    id: 'Intermediate' as const,
                    label: 'Intermediate',
                    desc: 'Help-wanted, features & bug fixes.',
                  },
                  {
                    id: 'Senior' as const,
                    label: 'Senior',
                    desc: 'Core architecture, systems & performance.',
                  },
                ].map((lvl) => {
                  const active = experienceLevel === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setExperienceLevel(lvl.id)}
                      className={`text-left px-4 py-3 rounded-lg border transition-all ${
                        active
                          ? 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600'
                          : 'bg-white border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-sm font-bold ${active ? 'text-emerald-950' : 'text-zinc-900'}`}
                        >
                          {lvl.label}
                        </span>
                        {active && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">{lvl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Skills & Technologies */}
            <div
              ref={skillsRef}
              tabIndex={-1}
              aria-label="Skills and technologies"
              aria-describedby="profile-skills-help"
              className="flex flex-col gap-3 pt-1 outline-none"
            >
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-700">
                  Skills &amp; Technologies
                </label>
                {selectedSkills.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSkills([])}
                    className="text-xs text-zinc-400 hover:text-rose-600 transition-colors"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <p
                id="profile-skills-help"
                role={skillsError ? 'alert' : undefined}
                className={`text-xs ${skillsError ? 'text-red-700' : 'text-zinc-500'}`}
              >
                {skillsError
                  ? 'Add at least one skill before saving.'
                  : 'Select at least one skill, or add a custom skill below.'}
              </p>
              <div className="flex flex-col gap-2.5 rounded-lg border border-zinc-100 bg-zinc-50/50 p-3.5">
                {Object.entries(SKILL_CATEGORIES).map(([category, skills]) => (
                  <div
                    key={category}
                    className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 w-24 shrink-0">
                      {category}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {skills.map((skill) => {
                        const isSelected = selectedSkills.some(
                          (s) => s.toLowerCase() === skill.toLowerCase(),
                        );
                        return (
                          <button
                            key={skill}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleSkill(skill)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                              isSelected
                                ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                                : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400 hover:text-zinc-900'
                            }`}
                          >
                            {skill}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {customAddedSkills.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 pt-1 border-t border-zinc-200/70">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 w-24 shrink-0">
                      Custom
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {customAddedSkills.map((skill) => (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className="px-2.5 py-1 rounded-md text-xs font-medium border bg-emerald-600 text-white border-emerald-700 inline-flex items-center gap-1.5 hover:bg-rose-600 hover:border-rose-700 transition-colors"
                          title="Click to remove"
                        >
                          <span>{skill}</span>
                          <span className="opacity-75">&times;</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleAddCustom} className="flex items-center gap-2">
                <input
                  type="text"
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors w-60"
                  placeholder="Add custom skill (e.g. GraphQL, Docker)"
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={!customSkill.trim()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 disabled:opacity-40 transition-colors"
                >
                  + Add
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* SECTION 2: ENGAGEMENT STRATEGY (Below fold on scroll) */}
        <section className="bg-white border border-zinc-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100 bg-zinc-50/50 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <div>
              <h2 className="text-base font-bold text-zinc-900">Engagement Strategy</h2>
              <p className="text-xs text-zinc-500">
                Choose where GitPick searches and prepare your default request.
              </p>
            </div>
          </div>

          <div className="p-6 flex flex-col gap-6">
            {/* Repo Search Preference */}
            <div className="flex flex-col gap-2.5">
              <label className="text-xs font-semibold text-zinc-700">Repo Search Preference</label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'balanced' as const,
                    label: 'Active Repos (100+ ★)',
                    desc: 'Active repositories with at least 100 stars.',
                    stars: 100,
                  },
                  {
                    id: 'global' as const,
                    label: 'Popular & Top Orgs (500+ ★)',
                    desc: 'High-visibility projects and major organizations for resume impact.',
                    stars: 500,
                  },
                  {
                    id: 'all' as const,
                    label: 'All Fresh Issues',
                    desc: 'Search every open, unassigned issue matching your languages.',
                    stars: 0,
                  },
                ].map((mode) => {
                  const active = discoveryFocus === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setDiscoveryFocus(mode.id);
                        setMinStars(mode.stars);
                      }}
                      className={`p-3.5 rounded-lg border text-left transition-all ${
                        active
                          ? 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600'
                          : 'bg-white border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-sm font-bold ${active ? 'text-emerald-950' : 'text-zinc-900'}`}
                        >
                          {mode.label}
                        </span>
                        {active && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                      </div>
                      <p className="text-xs text-zinc-500 mt-1 leading-relaxed">{mode.desc}</p>
                    </button>
                  );
                })}
              </div>

              {discoveryFocus === 'global' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2 p-4 rounded-lg bg-zinc-50 border border-zinc-200">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Minimum Stars
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={minStars}
                      onChange={(e) => setMinStars(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-mono focus:border-emerald-600 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Target GitHub Orgs (optional)
                    </label>
                    <input
                      type="text"
                      placeholder="canonical, fastapi, pydantic"
                      value={customOrgsText}
                      onChange={(e) => setCustomOrgsText(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-mono focus:border-emerald-600 outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Issue Claim Comment */}
            <div className="flex flex-col gap-3 pt-4 border-t border-zinc-100">
              <div>
                <label className="text-xs font-semibold text-zinc-700">Issue Claim Comment</label>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Your starting draft. You can review and edit it before posting on GitHub.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCustomCommentEnabled(false)}
                  className={`p-3.5 rounded-lg border text-left transition-all ${
                    !customCommentEnabled
                      ? 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600'
                      : 'bg-white border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="text-sm font-bold text-zinc-900">Default Comment</div>
                  <p className="text-xs text-zinc-500 mt-1 font-mono bg-white/80 border border-zinc-200 rounded p-2">
                    "Hey! I'm interested in working on this issue. Could you please assign it to
                    me?"
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCustomCommentEnabled(true)}
                  className={`p-3.5 rounded-lg border text-left transition-all ${
                    customCommentEnabled
                      ? 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600'
                      : 'bg-white border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="text-sm font-bold text-zinc-900">Custom Comment</div>
                  <p className="text-xs text-zinc-500 mt-1">
                    Write your own personalized claim message for GitHub issues.
                  </p>
                </button>
              </div>

              {customCommentEnabled && (
                <textarea
                  className="w-full rounded-lg border border-zinc-200 p-3 min-h-[84px] text-sm font-mono focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors resize-y"
                  placeholder="Hey, I'd love to take a stab at this..."
                  value={customCommentText}
                  onChange={(e) => setCustomCommentText(e.target.value)}
                />
              )}
            </div>
          </div>
        </section>

        {/* SECTION 3: CONNECTIONS & SECURITY (Compact Status Strip) */}
        <section className="bg-white border border-zinc-200 rounded-xl shadow-sm p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
            System &amp; Privacy Status
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-50 border border-zinc-200/80">
              <div className="flex items-center gap-2.5">
                <GitMerge className="w-4 h-4 text-zinc-500" />
                <span className="font-medium text-zinc-800">GitHub OAuth</span>
              </div>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                Connected
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-50 border border-zinc-200/80">
              <div className="flex items-center gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-zinc-500 shrink-0" />
                <span className="font-medium text-zinc-800 truncate" title={displayBackend}>
                  {byobUrl ? 'Custom BYOB' : 'Cloud Backend'}
                </span>
              </div>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
                RLS Active
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-50 border border-zinc-200/80">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-zinc-500" />
                <span className="font-medium text-zinc-800">Edge Functions</span>
              </div>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                Operational
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
