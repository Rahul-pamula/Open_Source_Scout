export type DiscoveryFocusMode = 'balanced' | 'global' | 'all';

export interface DiscoveryPreferences {
  focusMode: DiscoveryFocusMode;
  minStars: number;
  customOrgs: string[];
}

export const CURATED_GLOBAL_ORGS = [
  'canonical',
  'openapi',
  'fastapi',
  'pydantic',
  'vercel',
  'huggingface',
  'langchain-ai',
  'supabase',
] as const;

const STORAGE_KEY = 'oss_discovery_preferences';

export const DEFAULT_DISCOVERY_PREFERENCES: DiscoveryPreferences = {
  focusMode: 'balanced',
  minStars: 100,
  customOrgs: [],
};

export function getDiscoveryPreferences(): DiscoveryPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_DISCOVERY_PREFERENCES;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DISCOVERY_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<DiscoveryPreferences>;
    const focusMode: DiscoveryFocusMode =
      parsed.focusMode === 'global' || parsed.focusMode === 'all' ? parsed.focusMode : 'balanced';
    const minStars =
      typeof parsed.minStars === 'number' && parsed.minStars >= 0
        ? parsed.minStars
        : focusMode === 'global'
          ? 500
          : 100;
    const customOrgs = Array.isArray(parsed.customOrgs)
      ? parsed.customOrgs.map((o) => String(o).trim().replace(/^@/, '')).filter(Boolean)
      : [];

    return { focusMode, minStars, customOrgs };
  } catch {
    return DEFAULT_DISCOVERY_PREFERENCES;
  }
}

export function saveDiscoveryPreferences(prefs: DiscoveryPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const sanitized: DiscoveryPreferences = {
    focusMode: prefs.focusMode,
    minStars: Math.max(0, prefs.minStars),
    customOrgs: Array.from(
      new Set(prefs.customOrgs.map((o) => o.trim().replace(/^@/, '')).filter(Boolean)),
    ),
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
}
