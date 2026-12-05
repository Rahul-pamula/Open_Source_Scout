import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';

const mock = vi.hoisted(() => ({
  callback: null as null | ((event: string, session: Session | null) => void),
  profile: vi.fn(),
  oauth: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('../services/supabase', () => ({
  hasSupabaseConfig: () => true,
  getSupabaseConfig: () => ({ url: 'https://example.supabase.co' }),
  clearGitHubProviderToken: vi.fn(),
  persistGitHubProviderToken: vi.fn(),
  supabase: {
    auth: {
      onAuthStateChange: (callback: typeof mock.callback) => {
        mock.callback = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      signInWithOAuth: mock.oauth,
      signOut: mock.signOut,
    },
    from: () => ({
      select: () => ({ eq: () => ({ abortSignal: () => ({ maybeSingle: mock.profile }) }) }),
    }),
  },
}));
import { AuthProvider, useAuth } from './AuthContext';

const session = {
  user: { id: 'user-a', user_metadata: { user_name: 'alice' } },
} as unknown as Session;
const profile = {
  bio: 'Engineer',
  github_handle: 'alice',
  skills: ['typescript'],
  experience_level: 'Intermediate',
};

function Probe() {
  const auth = useAuth();
  return (
    <>
      <span>{auth.loading ? 'loading' : 'ready'}</span>
      <span>{auth.userProfile?.bio}</span>
      <span>{auth.userProfile?.github_handle}</span>
      <span>{auth.hasCompletedOnboarding ? 'setup complete' : 'setup required'}</span>
      {auth.profileError && <p role="alert">{auth.profileError}</p>}
      <button onClick={() => void auth.refreshProfile()}>Retry</button>
      <button onClick={() => void auth.signInWithGithub()}>Sign in</button>
    </>
  );
}
beforeEach(() => {
  vi.stubEnv('BASE_URL', '/gitpick/dev/');
  sessionStorage.clear();
  mock.profile.mockResolvedValue({ data: profile, error: null });
  mock.oauth.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('auth lifecycle', () => {
  it('loads one profile in StrictMode and does not refetch for token refresh', async () => {
    render(
      <StrictMode>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </StrictMode>,
    );
    act(() => {
      mock.callback?.('INITIAL_SESSION', session);
    });
    await screen.findByText('Engineer');
    act(() => {
      mock.callback?.('TOKEN_REFRESHED', { ...session });
    });
    expect(mock.profile).toHaveBeenCalledTimes(1);
    expect(screen.getByText('ready')).toBeTruthy();
  });

  it('shows a recoverable profile error instead of an empty onboarding profile', async () => {
    mock.profile.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    act(() => {
      mock.callback?.('SIGNED_IN', session);
    });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('alice')).toBeNull();
    fireEvent.click(screen.getByText('Retry'));
    await screen.findByText('Engineer');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('creates defaults only when the profile row is genuinely absent', async () => {
    mock.profile.mockResolvedValue({ data: null, error: null });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    act(() => {
      mock.callback?.('SIGNED_IN', session);
    });
    await screen.findByText('alice');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('setup required')).toBeTruthy();
  });

  it('keeps a saved profile complete after bio and skills are cleared', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    act(() => {
      mock.callback?.('SIGNED_IN', session);
    });
    await screen.findByText('setup complete');
    mock.profile.mockResolvedValue({ data: { ...profile, bio: '', skills: [] }, error: null });
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => expect(screen.queryByText('Engineer')).toBeNull());
    expect(screen.getByText('setup complete')).toBeTruthy();
  });

  it('does not carry completion into a different account with no saved profile', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    act(() => {
      mock.callback?.('SIGNED_IN', session);
    });
    await screen.findByText('setup complete');
    mock.profile.mockResolvedValue({ data: null, error: null });
    act(() => {
      mock.callback?.('SIGNED_IN', {
        ...session,
        user: { ...session.user, id: 'user-b', user_metadata: { user_name: 'bob' } },
      });
    });
    await screen.findByText('bob');
    expect(screen.getByText('setup required')).toBeTruthy();
  });

  it('ignores a profile response that arrives after sign-out', async () => {
    let finish!: (value: unknown) => void;
    mock.profile.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    act(() => {
      mock.callback?.('SIGNED_IN', session);
    });
    act(() => {
      mock.callback?.('SIGNED_OUT', null);
    });
    await act(async () => {
      finish({ data: profile, error: null });
    });
    expect(screen.queryByText('Engineer')).toBeNull();
    expect(screen.getByText('ready')).toBeTruthy();
  });

  it('sends OAuth back to the real Dev entry point, bypassing Pages 404 routing', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Sign in'));
    await waitFor(() => expect(mock.oauth).toHaveBeenCalled());
    expect(mock.oauth.mock.calls[0][0].options.redirectTo).toBe(
      `${window.location.origin}/gitpick/dev/?auth_callback=1`,
    );
  });
});
