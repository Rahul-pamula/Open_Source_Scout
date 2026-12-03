import type { NormalizedIssue, NormalizedComment, NormalizedRepo, GitHubSnapshot } from './types.ts';
import { getSecret } from './secrets.ts';

export class GitHubAdapter {
  constructor(private readonly overrideToken?: string) {}

  private get token(): string {
    if (this.overrideToken !== undefined) {
      return this.overrideToken;
    }
    try {
      return getSecret('GITHUB_TOKEN');
    } catch (e) {
      console.warn('[GitHubAdapter] No GITHUB_TOKEN provided. Using unauthenticated public endpoints.');
      return '';
    }
  }

  private get headers(): HeadersInit {
    const h: Record<string, string> = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Open-Source-Scout-Agent',
    };
    const t = this.token;
    if (t) {
      h['Authorization'] = `Bearer ${t}`;
    }
    return h;
  }

  /**
   * Search for issues on GitHub
   * @param query The GitHub search query
   * @param limit Max results to return
   */
  async searchIssues(query: string, limit: number = 10): Promise<NormalizedIssue[]> {
    const url = new URL('https://api.github.com/search/issues');
    url.searchParams.append('q', query);
    url.searchParams.append('per_page', limit.toString());

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub API Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const data = await response.json();
    return data.items.map(this.normalizeIssue.bind(this));
  }

  /**
   * Search for active, starred repositories matching skills/topics/orgs.
   */
  async searchRepositories(query: string, limit: number = 12): Promise<NormalizedRepo[]> {
    const url = new URL('https://api.github.com/search/repositories');
    url.searchParams.append('q', query);
    url.searchParams.append('sort', 'updated');
    url.searchParams.append('order', 'desc');
    url.searchParams.append('per_page', limit.toString());

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub Repo Search Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const data = await response.json();
    return (data.items || []).map((repo: any) => ({
      fullName: repo.full_name,
      stars: typeof repo.stargazers_count === 'number' ? repo.stargazers_count : 0,
      language: repo.language ?? null,
      topics: Array.isArray(repo.topics) ? repo.topics : [],
      pushedAt: repo.pushed_at || repo.updated_at || '',
    }));
  }

  /**
   * Fetch repository metadata (stars, language, topics) for direct-search hydration.
   */
  async fetchRepositoryMeta(owner: string, repo: string): Promise<NormalizedRepo | null> {
    const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.headers,
    });
    if (!response.ok) return null;
    const data = await response.json();
    return {
      fullName: data.full_name || `${owner}/${repo}`,
      stars: typeof data.stargazers_count === 'number' ? data.stargazers_count : 0,
      language: data.language ?? null,
      topics: Array.isArray(data.topics) ? data.topics : [],
      pushedAt: data.pushed_at || data.updated_at || '',
    };
  }

  /**
   * Fetch comments for a specific issue
   */
  async fetchIssueComments(owner: string, repo: string, issueNumber: number, page: number = 1): Promise<NormalizedComment[]> {
    const url = new URL(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/comments`);
    url.searchParams.append('per_page', '100'); // GitHub max
    url.searchParams.append('page', page.toString());

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub API Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const data = await response.json();
    return data.map(this.normalizeComment);
  }

  /**
   * Fetch a specific issue by owner, repo, and number
   */
  async fetchIssue(owner: string, repo: string, issueNumber: number): Promise<NormalizedIssue> {
    const url = new URL(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`);
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub API Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const data = await response.json();
    return this.normalizeIssue(data);
  }

  /**
   * Map the raw GitHub issue payload into our normalized format.
   */
  private normalizeIssue(raw: any): NormalizedIssue {
    const repoApiUrl = raw.repository_url || '';
    const repoName = repoApiUrl.replace('https://api.github.com/repos/', '');
    const repoUrl = `https://github.com/${repoName}`;

    return {
      id: raw.node_id || raw.id.toString(),
      url: raw.html_url,
      title: raw.title,
      body: raw.body || '',
      repoName: repoName,
      repoUrl: repoUrl,
      state: raw.state,
      isAssigned: raw.assignee !== null,
      labels: (raw.labels || []).map((l: any) => l.name),
      createdAt: raw.created_at,
      updatedAt: raw.updated_at,
      commentsCount: typeof raw.comments === 'number' ? raw.comments : 0,
    };
  }

  private normalizeComment(raw: any): NormalizedComment {
    return {
      id: raw.id.toString(),
      author: raw.user?.login || 'unknown',
      body: raw.body || '',
      createdAt: raw.created_at,
      updatedAt: raw.updated_at,
    };
  }

  /**
   * Post a comment to a specific issue on GitHub
   */
  async postComment(owner: string, repo: string, issueNumber: number, body: string): Promise<{ commentId: string, url: string }> {
    const t = this.token;
    if (!t) {
      throw new Error('Cannot post comment without a GITHUB_TOKEN configured.');
    }

    const url = `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/comments`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ body })
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub API Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const data = await response.json();
    return {
      commentId: data.id.toString(),
      url: data.html_url
    };
  }

  /**
   * Fetch a complete snapshot of an issue for Phase 6 Monitoring & Reconciliation.
   */
  async fetchSnapshot(owner: string, repo: string, issueNumber: number, trackedIssueId: string): Promise<GitHubSnapshot> {
    const url = new URL(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`);
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub API Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const raw = await response.json();
    
    // Fetch comments (just the latest page for now)
    const comments = await this.fetchIssueComments(owner, repo, issueNumber, 1);

    return {
      trackedIssueId,
      githubIssueUrl: raw.html_url,
      state: raw.state as 'open' | 'closed',
      stateReason: raw.state_reason || null,
      assignees: (raw.assignees || []).map((a: any) => a.login),
      comments: comments,
      relatedPullRequests: []
    };
  }
}

export const githubAdapter = new GitHubAdapter();

/**
 * Returns a per-request GitHubAdapter using the caller's OAuth token when provided,
 * falling back to the server's read-only GITHUB_TOKEN for public search/read endpoints.
 */
export function createGitHubClient(req?: Request): GitHubAdapter {
  const userToken = req?.headers.get('x-github-token')?.trim();
  return userToken ? new GitHubAdapter(userToken) : githubAdapter;
}

/**
 * Returns a per-request GitHubAdapter for write operations (e.g. posting comments).
 * Requires the caller's own GitHub OAuth token so actions never impersonate the platform operator,
 * unless ALLOW_SHARED_GITHUB_TOKEN=true is explicitly set for single-tenant self-hosting.
 */
export function createUserGitHubWriteClient(req: Request): GitHubAdapter {
  const userToken = req.headers.get('x-github-token')?.trim();
  if (userToken) {
    return new GitHubAdapter(userToken);
  }
  if (Deno.env.get('ALLOW_SHARED_GITHUB_TOKEN') === 'true') {
    return githubAdapter;
  }
  throw new Error(
    'Unauthorized: GitHub OAuth token is required to post comments. Please sign out and sign in with GitHub again.',
  );
}
