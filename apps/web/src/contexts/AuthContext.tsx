import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';
import { type Session, type User, type AuthChangeEvent } from '@supabase/supabase-js';
import {
  supabase,
  hasSupabaseConfig,
  persistGitHubProviderToken,
  clearGitHubProviderToken,
} from '../services/supabase';
import type { UserProfile, ExperienceLevel } from '../types/user';
import { normalizeExperienceLevel, createDefaultUserProfile } from '../types/user';

export type { UserProfile, ExperienceLevel };

interface AuthContextType {
  session: Session | null;
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  signInWithGithub: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateExperienceLevel: (level: ExperienceLevel) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const { data } = await supabase
        .from('users')
        .select(
          'bio, skills, github_handle, automation_count_today, last_automation_date, custom_comment_enabled, custom_comment_text, experience_level',
        )
        .eq('id', userId)
        .maybeSingle();

      if (data) {
        data.experience_level = normalizeExperienceLevel(data.experience_level);
      }
      setUserProfile(data || createDefaultUserProfile(null));
    } catch (e) {
      console.error('Failed to fetch profile', e);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  useEffect(() => {
    if (!hasSupabaseConfig()) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const hasAuthCode =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('code');

    const initAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!mounted) return;

      setSession(session);
      setUser(session?.user ?? null);
      if (session?.provider_token) {
        persistGitHubProviderToken(session.provider_token);
      }

      if (session?.user) {
        await fetchProfile(session.user.id);
      }

      // If PKCE ?code= exchange is still in flight, let onAuthStateChange clear loading
      if (mounted && (!hasAuthCode || session)) {
        setLoading(false);
      }
    };

    initAuth();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      async (_event: AuthChangeEvent, session: Session | null) => {
        if (!mounted) return;
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.provider_token) {
          persistGitHubProviderToken(session.provider_token);
        } else if (!session) {
          clearGitHubProviderToken();
        }

        if (session?.user) {
          await fetchProfile(session.user.id);
        } else {
          setUserProfile(null);
        }

        if (mounted) setLoading(false);
      },
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signInWithGithub = useCallback(async () => {
    if (!hasSupabaseConfig()) throw new Error('Supabase is not configured.');
    await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        scopes: 'public_repo read:user user:email',
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}app`,
      },
    });
  }, []);

  const signOut = useCallback(async () => {
    if (!hasSupabaseConfig()) return;
    clearGitHubProviderToken();
    await supabase.auth.signOut();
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
