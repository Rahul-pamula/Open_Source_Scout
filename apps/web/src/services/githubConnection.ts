type GitHubSession = { user: { id: string }; provider_token?: string | null } | null;
type Connection = { userId: string; token: string };
const key = (project: string) => `gitpick_github_connection:${project}`;
let active: { project: string; userId: string; token: string | null; volatile: boolean } | null =
  null;

function read(project: string, userId: string): string | null {
  const matching = active?.project === project && active.userId === userId;
  if (matching && active?.volatile) return active.token;
  let value: string | null;
  try {
    value = localStorage.getItem(key(project));
  } catch {
    return matching ? active?.token || null : null;
  }
  try {
    const raw: unknown = JSON.parse(value || 'null');
    if (
      raw &&
      typeof raw === 'object' &&
      'userId' in raw &&
      raw.userId === userId &&
      'token' in raw &&
      typeof raw.token === 'string'
    )
      return raw.token.trim() || null;
    return null;
  } catch {
    return null;
  }
}

function remove(project: string) {
  try {
    localStorage.removeItem(key(project));
  } catch {
    /* Storage may be unavailable. */
  }
}

/** Bind credentials before rendering authenticated routes. Supabase refreshes omit provider_token. */
export function syncGitHubConnection(project: string | null, session: GitHubSession) {
  if (!project || !session) {
    if (project) remove(project);
    else if (active) remove(active.project);
    active = null;
    try {
      sessionStorage.removeItem('OSS_GITHUB_PROVIDER_TOKEN');
    } catch {
      /* Unavailable. */
    }
    return;
  }
  const userId = session.user.id;
  if (active?.project === project && active.userId !== userId) remove(project);
  let token = session.provider_token?.trim() || read(project, userId);
  // Migrate an existing tab only when the old cache proves which account owned its token.
  try {
    if (!token && sessionStorage.getItem('gitpick_discovery_scope') === `${project}:${userId}`) {
      token = sessionStorage.getItem('OSS_GITHUB_PROVIDER_TOKEN')?.trim() || null;
    }
    sessionStorage.removeItem('OSS_GITHUB_PROVIDER_TOKEN');
  } catch {
    /* A valid token can still be used in memory. */
  }
  active = { project, userId, token, volatile: false };
  try {
    if (token) {
      const connection: Connection = { userId, token };
      localStorage.setItem(key(project), JSON.stringify(connection));
    } else remove(project);
  } catch {
    active.volatile = true;
  }
}

export function clearGitHubConnection() {
  if (active) remove(active.project);
  active = null;
  try {
    sessionStorage.removeItem('OSS_GITHUB_PROVIDER_TOKEN');
  } catch {
    /* Unavailable. */
  }
}

export function githubConnectionHeaders(): Record<string, string> {
  if (!active) return {};
  // Read durable storage on each request so another tab's sign-out cannot leave a stale token.
  const token = active.volatile ? active.token : read(active.project, active.userId);
  return token ? { 'x-github-token': token } : {};
}
