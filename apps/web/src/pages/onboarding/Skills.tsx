import { useState } from 'react';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Loader2, ArrowRight, ArrowLeft, HelpCircle } from 'lucide-react';
import type { ExperienceLevel } from '../../types/user';
import type { CategorizedSkillsCollection } from '../../types/skills';
import {
  getDiscoveryPreferences,
  saveDiscoveryPreferences,
  type DiscoveryFocusMode,
} from '../../utils/discoveryPreferences';

export type { ExperienceLevel, CategorizedSkillsCollection };

// ── Data ────────────────────────────────────────────────────────────────────

const LANGUAGES = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Go',
  'Rust',
  'Java',
  'C++',
  'C',
  'Ruby',
  'PHP',
  'Kotlin',
  'Swift',
];

const DOMAINS = [
  'AI/ML',
  'DevTools',
  'Web3',
  'CLI',
  'Infrastructure',
  'Mobile',
  'Databases',
  'Security',
  'Compilers',
  'Networking',
];

const EXPERIENCE_LEVELS: ExperienceLevel[] = ['Beginner', 'Intermediate', 'Senior'];

// ── Types ────────────────────────────────────────────────────────────────────

export interface SkillsFormData {
  languages: string[];
  frameworks: string[];
  domains: string[];
  experience: ExperienceLevel | null;
}

interface SkillsProps {
  onBack: () => void;
  onComplete: () => Promise<void>;
  bio: string;
  githubHandle: string;
}

export function buildCategorizedSkillPayload(
  languages: string[],
  frameworks: string[],
  domains: string[],
): CategorizedSkillsCollection {
  return {
    languages: Array.from(new Set(languages)),
    frameworks: Array.from(new Set(frameworks)),
    domains: Array.from(new Set(domains)),
  };
}

// ── Sub-components ───────────────────────────────────────────────────────────

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
  id,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (val: string) => void;
  id: string;
}) {
  return (
    <fieldset>
      <legend className="flex items-center gap-2 text-xs font-semibold text-zinc-900 mb-1.5 uppercase tracking-wide ">
        <span>{label}</span>
        {selected.length > 0 && (
          <span className="rounded-full text-[11px] px-1.5 py-0.5 bg-zinc-900 text-white ">
            {selected.length}
          </span>
        )}
      </legend>
      <div className="flex flex-wrap gap-1.5" id={id}>
        {options.map((opt) => {
          const active = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              id={`chip-${id}-${opt.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`}
              onClick={() => onToggle(opt)}
              aria-pressed={active}
              className={`rounded-lg px-2.5 py-1 text-xs  border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-1 ${
                active
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-600'
                  : 'bg-white text-zinc-600 border-zinc-300 hover:border-zinc-900 hover:text-zinc-900'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

export function Skills({ onBack, onComplete, bio, githubHandle }: SkillsProps) {
  const { user } = useAuth();

  const [languages, setLanguages] = useState<string[]>([]);
  const [frameworks] = useState<string[]>([]);
  const [domains, setDomains] = useState<string[]>([]);
  const [customSkills, setCustomSkills] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [discoveryFocus, setDiscoveryFocus] = useState<DiscoveryFocusMode>(
    () => getDiscoveryPreferences().focusMode,
  );
  const [experience, setExperience] = useState<ExperienceLevel | null>(null);
  const [errors, setErrors] = useState<Partial<Record<'languages' | 'experience', string>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const addCustomSkill = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    if (!customSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setCustomSkills((prev) => [...prev, trimmed]);
    }
    setCustomInput('');
  };

  const toggle = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    val: string,
  ) => {
    setList((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
    // Clear language error on interaction
    if (list === languages || setList === setLanguages) {
      setErrors((e) => ({ ...e, languages: undefined }));
    }
  };

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (languages.length === 0) next.languages = 'Select at least one language.';
    if (!experience) next.experience = 'Experience level is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate() || !user) return;

    setIsLoading(true);
    setServerError(null);

    try {
      const categorized = buildCategorizedSkillPayload(languages, frameworks, domains);
      const allSkills = Array.from(
        new Set([
          ...categorized.languages,
          ...categorized.frameworks,
          ...categorized.domains,
          ...customSkills,
        ]),
      );

      const { error } = await supabase.from('users').upsert({
        id: user.id,
        bio,
        github_handle: githubHandle,
        skills: allSkills,
        experience_level: experience,
        updated_at: new Date().toISOString(),
      });

      if (error) throw new Error(error.message);
      const currentPrefs = getDiscoveryPreferences();
      saveDiscoveryPreferences({
        ...currentPrefs,
        focusMode: discoveryFocus,
        minStars: discoveryFocus === 'global' ? 500 : 100,
      });
      await onComplete();
    } catch (err) {
      const e = err as Error;
      if (e.message?.includes("Could not find the 'experience_level' column")) {
        setServerError(
          "Database schema is outdated: missing 'experience_level' column. Please run the setup command again or apply the latest database migrations.",
        );
      } else {
        setServerError(e.message || 'Failed to save profile. Try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight mb-0.5">Define your skills.</h1>
        <p className="text-zinc-500  text-xs">
          Choose the technologies you know to find relevant issues.
        </p>
      </div>

      {serverError && (
        <div
          id="skills-server-error"
          role="alert"
          className="rounded-lg bg-red-50 border border-red-200 text-red-600 p-3  text-sm"
        >
          {serverError}
        </div>
      )}

      {/* Languages */}
      <div className="flex flex-col gap-1">
        <ChipGroup
          id="languages"
          label="Primary Languages *"
          options={LANGUAGES}
          selected={languages}
          onToggle={(v) => toggle(languages, setLanguages, v)}
        />
        {errors.languages && (
          <p id="languages-error" role="alert" className="text-red-500 text-xs  mt-1">
            {errors.languages}
          </p>
        )}
      </div>

      {/* Domains */}
      <ChipGroup
        id="domains"
        label="Domain Interests"
        options={DOMAINS}
        selected={domains}
        onToggle={(v) => toggle(domains, setDomains, v)}
      />

      {/* Custom / Missing Skills */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="custom-skill-input"
          className="text-xs font-semibold text-zinc-900 uppercase tracking-wide "
        >
          Other Skills (Optional)
        </label>
        <div className="flex gap-2">
          <input
            id="custom-skill-input"
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomSkill();
              }
            }}
            placeholder="Add any skill we missed (e.g. Docker, GraphQL, Elixir)"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs  focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={addCustomSkill}
            className="rounded-lg px-3 py-1.5 text-xs  font-bold border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-zinc-800 transition-colors"
          >
            + Add
          </button>
        </div>
        {customSkills.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {customSkills.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => setCustomSkills((prev) => prev.filter((s) => s !== skill))}
                className="rounded-lg px-2.5 py-0.5 text-xs  bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors"
                title="Click to remove"
              >
                {skill} ×
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Experience Level */}
      <div className="flex flex-col gap-1">
        <fieldset>
          <legend className="flex items-center justify-between text-xs font-semibold text-zinc-900 mb-1.5 uppercase tracking-wide ">
            <span>Experience Level *</span>
            <span
              className="text-xs  text-zinc-400 flex items-center gap-1 cursor-help hover:text-zinc-600 transition-colors normal-case"
              title="Calibrates discovery search: Beginners receive good-first-issues, Intermediates receive features, and Seniors receive core architecture tasks."
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>How matching works</span>
            </span>
          </legend>
          <div className="flex flex-wrap gap-2.5" id="experience-level">
            {EXPERIENCE_LEVELS.map((level) => (
              <label
                key={level}
                htmlFor={`exp-${level.toLowerCase()}`}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 border cursor-pointer  text-xs transition-colors ${
                  experience === level
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-zinc-300 text-zinc-600 hover:border-zinc-900 hover:text-zinc-900'
                }`}
              >
                <input
                  type="radio"
                  id={`exp-${level.toLowerCase()}`}
                  name="experience"
                  value={level}
                  checked={experience === level}
                  onChange={() => {
                    setExperience(level);
                    setErrors((e) => ({ ...e, experience: undefined }));
                  }}
                  className="h-3.5 w-3.5 accent-emerald-700"
                />
                {level}
              </label>
            ))}
          </div>
        </fieldset>
        {errors.experience && (
          <p id="experience-error" role="alert" className="text-red-500 text-xs  mt-1">
            {errors.experience}
          </p>
        )}
      </div>

      {/* Discovery Focus Preference */}
      <fieldset>
        <legend className="text-xs font-semibold text-zinc-900 mb-1.5 uppercase tracking-wide ">
          Repo Preference (Changeable in Settings)
        </legend>
        <div className="flex flex-wrap gap-2">
          {[
            {
              id: 'balanced' as const,
              label: 'Active Repos (100+ ★ · Active projects)',
            },
            {
              id: 'global' as const,
              label: 'Popular & Global Repos (500+ ★ & Top Orgs)',
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDiscoveryFocus(opt.id)}
              aria-pressed={discoveryFocus === opt.id}
              className={`rounded-lg px-3 py-1.5 text-xs  border transition-colors ${
                discoveryFocus === opt.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-zinc-300 text-zinc-600 hover:border-zinc-900 hover:text-zinc-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Actions */}
      <div className="flex justify-between items-center pt-2 border-t border-zinc-100">
        <button
          id="skills-back"
          type="button"
          onClick={onBack}
          disabled={isLoading}
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 flex items-center gap-1"
        >
          <ArrowLeft size={14} /> Back
        </button>

        <button
          id="skills-submit"
          type="button"
          onClick={handleSubmit}
          disabled={isLoading}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
          {isLoading ? 'Saving...' : 'Finish Setup'}
        </button>
      </div>
    </div>
  );
}
