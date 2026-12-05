import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { type Session, type User } from '@supabase/supabase-js';
import {
  supabase,
  hasSupabaseConfig,
  persistGitHubProviderToken,
  clearGitHubProviderToken,
  getSupabaseConfig,
} from '../services/supabase';
import type { UserProfile, ExperienceLevel } from '../types/user';
import { normalizeExperienceLevel, createDefaultUserProfile } from '../types/user';

import { clearDiscoveryCache, scopeDiscoveryCache } from '../services/discoveryCache';

export type { UserProfile, ExperienceLevel };

interface AuthContextType {
  session: Session | null;
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  profileError: string | null;
  hasCompletedOnboarding: boolean;
  signInWithGithub: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateExperienceLevel: (level: ExperienceLevel) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const user = session?.user ?? null;
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(hasSupabaseConfig);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const currentUser = useRef(user);
  currentUser.current = user;
  const requestVersion = useRef(0);
  const inFlight = useRef<{
    userId: string;
    promise: Promise<{ profile: UserProfile; saved: boolean }>;
  } | null>(null);

  const fetchProfile = useCallback(async () => {
    const target = currentUser.current;
    if (!target) return;
    const version = ++requestVersion.current;
    setProfileLoading(true);
    setProfileError(null);
    try {
      // Share the request across StrictMode effect replay and simultaneous refreshes.
      if (inFlight.current?.userId !== target.id) {
        const promise = (async () => {
          const { data, error } = await supabase
            .from('users')
            .select(
              'bio, skills, github_handle, automation_count_today, last_automation_date, custom_comment_enabled, custom_comment_text, experience_level',
            )
            .eq('id', target.id)
            .abortSignal(AbortSignal.timeout(15000))
            .maybeSingle();
          if (error) throw error;
          const profile = data
            ? ({
                ...data,
                experience_level: normalizeExperienceLevel(data.experience_level),
              } as UserProfile)
            : createDefaultUserProfile(target);
          return { profile, saved: Boolean(data) };
        })();
        inFlight.current = { userId: target.id, promise };
      }
      const { profile, saved } = await inFlight.current.promise;
      if (version === requestVersion.current && currentUser.current?.id === target.id) {
        setUserProfile(profile);
        // The users row is first created by Finish Setup. Editable bio/skills are not completion flags.
        setHasCompletedOnboarding(saved);
        setProfileUserId(target.id);
      }
    } catch {
      if (version === requestVersion.current && currentUser.current?.id === target.id) {
        setProfileError(
          'We could not load your profile. Please try again. Your saved profile has not changed.',
        );
        setProfileUserId(target.id);
      }
    } finally {
      if (version === requestVersion.current) {
        inFlight.current = null;
        setProfileLoading(false);
      }
    }
  }, []);

  const refreshProfile = fetchProfile;

  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    // INITIAL_SESSION handles initialization. Never await database work in this callback.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: string, nextSession: Session | null) => {
      const nextId = nextSession?.user.id ?? null;
      if (
        scopeDiscoveryCache(nextId ? `${getSupabaseConfig()?.url}:${nextId}` : null) ||
        !nextSession
      ) {
        clearGitHubProviderToken();
      }
      if (nextSession?.provider_token) persistGitHubProviderToken(nextSession.provider_token);
      setSession(nextSession);
      setAuthLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user?.id) {
      void fetchProfile();
    } else {
      setUserProfile(null);
      setHasCompletedOnboarding(false);
      setProfileUserId(null);
      setProfileError(null);
      setProfileLoading(false);
      inFlight.current = null;
    }
    return () => {
      requestVersion.current += 1;
    };
  }, [user?.id, fetchProfile]);

  const loading =
    authLoading || !!(user && (profileUserId !== user.id || (profileLoading && !userProfile)));

  const signInWithGithub = useCallback(async () => {
    if (!hasSupabaseConfig()) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        scopes: 'public_repo read:user user:email',
        // Use the real directory entry point: GitHub Pages cannot serve SPA callback routes.
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}?auth_callback=1`,
      },
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    if (!hasSupabaseConfig()) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    clearGitHubProviderToken();
    clearDiscoveryCache();
  }, []);

  const updateExperienceLevel = useCallback(
    async (level: ExperienceLevel) => {
      if (!user) throw new Error('No authenticated user');
      const previous = userProfile?.experience_level;
      // Optimistic update
      setUserProfile((prev) => (prev ? { ...prev, experience_level: level } : null));

      try {
        const { error } = await supabase
          .from('users')
          .update({ experience_level: level })
          .eq('id', user.id);
        if (error) throw error;
      } catch (err) {
        // Revert on error
        setUserProfile((prev) => (prev ? { ...prev, experience_level: previous } : null));
        throw err;
      }
    },
    [user, userProfile?.experience_level],
  );

  const value = useMemo(
    () => ({
      session,
      user,
      userProfile,
      loading,
      profileError,
      hasCompletedOnboarding,
      signInWithGithub,
      signOut,
      refreshProfile,
      updateExperienceLevel,
    }),
    [
      session,
      user,
      userProfile,
      loading,
      profileError,
      hasCompletedOnboarding,
      signInWithGithub,
      signOut,
      refreshProfile,
      updateExperienceLevel,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
