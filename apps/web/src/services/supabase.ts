import { createClient } from '@supabase/supabase-js';

const normalizeSupabaseValue = (value: string | null | undefined) => {
  const normalized = value?.trim();
  return normalized ? normalized : null;
};

const readStorageItem = (key: string) => {
  try {
    if (typeof window === 'undefined') return null;
    return normalizeSupabaseValue(window.localStorage.getItem(key));
  } catch {
    return null;
  }
};

const getStoredUrl = () => {
  return (
    readStorageItem('OSS_SUPABASE_URL') ||
    normalizeSupabaseValue(
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_SUPABASE_URL
        : undefined,
    ) ||
    null
  );
};

const getStoredKey = () => {
  return (
    readStorageItem('OSS_SUPABASE_ANON_KEY') ||
    normalizeSupabaseValue(
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_SUPABASE_ANON_KEY
        : undefined,
    ) ||
    null
  );
};

export const getSupabaseConfig = () => {
  const url = getStoredUrl();
  const key = getStoredKey();

  if (!url || !key) {
    return null;
  }

  return { url, key };
};

export const hasSupabaseConfig = () => !!getSupabaseConfig();

export const setSupabaseConfig = (url: string, key: string) => {
  const normalizedUrl = normalizeSupabaseValue(url);
  const normalizedKey = normalizeSupabaseValue(key);

  if (!normalizedUrl || !normalizedKey) {
    throw new Error('Supabase URL and anon key are required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    throw new Error('Enter a valid Supabase project URL.');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (
    (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== '/'
  ) {
    throw new Error(
      'Use an HTTPS project URL without a path, credentials, or query parameters. HTTP is supported only for localhost.',
    );
  }
  localStorage.setItem('OSS_SUPABASE_URL', parsed.origin);
  localStorage.setItem('OSS_SUPABASE_ANON_KEY', normalizedKey);
};

export const clearSupabaseConfig = () => {
  localStorage.removeItem('OSS_SUPABASE_URL');
  localStorage.removeItem('OSS_SUPABASE_ANON_KEY');
};

export {
  syncGitHubConnection,
  clearGitHubConnection as clearGitHubProviderToken,
  githubConnectionHeaders as getGitHubTokenHeaders,
} from './githubConnection';

// Singleton client instance — created once, reused forever.
// NEVER call createClient() inside a component or on every render.
let _cachedClient: ReturnType<typeof createClient> | null = null;
let _cachedUrl: string | null = null;
let _cachedKey: string | null = null;

const getSupabaseClient = () => {
  const config = getSupabaseConfig();
  if (!config) return null;

  // Return existing client if config hasn't changed
  if (_cachedClient && _cachedUrl === config.url && _cachedKey === config.key) {
    return _cachedClient;
  }

  // Config changed (e.g. user set up a new project) — create a fresh client
  // Use PKCE flow so access_token / provider_token / refresh_token never appear in the URL
  _cachedClient = createClient(config.url, config.key, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  _cachedUrl = config.url;
  _cachedKey = config.key;
  return _cachedClient;
};

export const supabase = new Proxy({} as any, {
  get(_target, prop) {
    const client = getSupabaseClient();

    if (!client) {
      throw new Error(
        'GitPick is not connected to a Supabase project. Please configure the project URL and anon key in the Connect screen.',
      );
    }

    const value = Reflect.get(client as object, prop);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
