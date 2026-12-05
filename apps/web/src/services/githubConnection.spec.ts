import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  syncGitHubConnection,
  clearGitHubConnection,
  githubConnectionHeaders,
} from './githubConnection';

const project = 'https://dev.example.test';
const session = (id: string, token?: string) => ({ user: { id }, provider_token: token });
beforeEach(() => {
  const values = new Map<string, string>();
  // Node 25 exposes a different global localStorage; use an isolated browser-style store.
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => {
      values.set(name, value);
    },
    removeItem: (name: string) => {
      values.delete(name);
    },
    clear: () => values.clear(),
  });
  clearGitHubConnection();
  sessionStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  clearGitHubConnection();
  vi.unstubAllGlobals();
});

it('keeps the caller token when Supabase refresh omits it and after a fresh mobile page', async () => {
  syncGitHubConnection(project, session('alice', 'fixture-alice'));
  syncGitHubConnection(project, session('alice'));
  expect(githubConnectionHeaders()).toEqual({ 'x-github-token': 'fixture-alice' });
  sessionStorage.clear();
  vi.resetModules();
  const fresh = await import('./githubConnection');
  expect(fresh.githubConnectionHeaders()).toEqual({});
  fresh.syncGitHubConnection(project, session('alice'));
  expect(fresh.githubConnectionHeaders()).toEqual({ 'x-github-token': 'fixture-alice' });
  fresh.clearGitHubConnection();
});

it('never reuses credentials across accounts or Dev/Prod projects', () => {
  syncGitHubConnection(project, session('alice', 'fixture-alice'));
  syncGitHubConnection('https://prod.example.test', session('alice'));
  expect(githubConnectionHeaders()).toEqual({});
  syncGitHubConnection(project, session('bob'));
  expect(githubConnectionHeaders()).toEqual({});
  syncGitHubConnection(project, session('alice'));
  expect(githubConnectionHeaders()).toEqual({});
});

it('removes persisted credentials on sign-out and observes another tab clearing them', () => {
  syncGitHubConnection(project, session('alice', 'fixture-alice'));
  localStorage.removeItem(`gitpick_github_connection:${project}`);
  expect(githubConnectionHeaders()).toEqual({});
  syncGitHubConnection(project, session('alice', 'fixture-alice'));
  syncGitHubConnection(project, null);
  expect(githubConnectionHeaders()).toEqual({});
  expect(localStorage.getItem(`gitpick_github_connection:${project}`)).toBeNull();
});

it('migrates a legacy tab only when its account and project match', () => {
  sessionStorage.setItem('gitpick_discovery_scope', `${project}:alice`);
  sessionStorage.setItem('OSS_GITHUB_PROVIDER_TOKEN', 'fixture-legacy');
  syncGitHubConnection(project, session('alice'));
  expect(githubConnectionHeaders()).toEqual({ 'x-github-token': 'fixture-legacy' });
  clearGitHubConnection();
  sessionStorage.setItem('OSS_GITHUB_PROVIDER_TOKEN', 'fixture-other');
  syncGitHubConnection(project, session('bob'));
  expect(githubConnectionHeaders()).toEqual({});
  expect(sessionStorage.getItem('OSS_GITHUB_PROVIDER_TOKEN')).toBeNull();
});

it('uses memory when browser storage cannot be written and survives a token refresh', () => {
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('Storage unavailable');
  });
  syncGitHubConnection(project, session('alice', 'fixture-memory'));
  syncGitHubConnection(project, session('alice'));
  expect(githubConnectionHeaders()).toEqual({ 'x-github-token': 'fixture-memory' });
  clearGitHubConnection();
  expect(githubConnectionHeaders()).toEqual({});
});

it('rejects corrupt stored credentials instead of sending a cached token', () => {
  syncGitHubConnection(project, session('alice', 'fixture-alice'));
  localStorage.setItem(`gitpick_github_connection:${project}`, '{bad json');
  expect(githubConnectionHeaders()).toEqual({});
});
