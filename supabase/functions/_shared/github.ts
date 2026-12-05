import type { NormalizedIssue, NormalizedComment, NormalizedRepo, GitHubSnapshot } from './types.ts';
import { githubIssuePath } from './githubTarget.ts';
import { HttpError } from './httpError.ts';

export class GitHubAdapter {
  constructor(private readonly token: string) {
    if (!token.trim()) {
      throw new HttpError(401, 'Unauthorized: Reconnect GitHub to continue with your own account.');
    }
  }

  // One attempt only, including writes. A rate limit must never trigger a retry burst.
  private async request(url: string, init: RequestInit): Promise<Response> {
    const response = await fetch(url, { ...init, signal: init.signal || AbortSignal.timeout(15000) });
    if (response.status === 401) {
      throw new HttpError(401, 'Unauthorized: Your GitHub connection expired. Sign out and sign in again.');
    }
    if (response.status === 403 || response.status === 429) {
      const body = await response.clone().json().catch(() => ({}));
      const limited = response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0' ||
        response.headers.has('retry-after') || /rate limit|secondary rate|abuse detection/i.test(body.message || '');
      if (limited) {
        const retry = Number(response.headers.get('retry-after'));
        const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
        const seconds = Math.max(60, Number.isFinite(retry) ? retry : 0,
          Number.isFinite(reset) ? Math.ceil((reset - Date.now()) / 1000) : 0);
        throw new HttpError(429, `GitHub has temporarily limited your account. Try again in ${Math.ceil(seconds / 60)} minutes.`);
      }
      throw new HttpError(403, 'Your GitHub account does not have access to this resource.');
    }
    return response;
  }

  private get headers(): HeadersInit {
    const h: Record<string, string> = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'GitPick',
      'Content-Type': 'application/json',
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

    const response = await this.request(url.toString(), {
      method: 'GET',
      headers: this.headers,
      signal: AbortSignal.timeout(15000),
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

    const response = await this.request(url.toString(), {
      method: 'GET',
      headers: this.headers,
      signal: AbortSignal.timeout(15000),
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
    const response = await this.request(url, {
      method: 'GET',
      headers: this.headers,
      signal: AbortSignal.timeout(15000),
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
    const url = new URL(`${githubIssuePath(owner, repo, issueNumber)}/comments`);
    url.searchParams.append('per_page', '100'); // GitHub max
    url.searchParams.append('page', page.toString());

    const response = await this.request(url.toString(), {
      method: 'GET',
      headers: this.headers,
      signal: AbortSignal.timeout(15000),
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
    const url = new URL(githubIssuePath(owner, repo, issueNumber));
    const response = await this.request(url.toString(), {
      method: 'GET',
      headers: this.headers,
      signal: AbortSignal.timeout(15000),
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

  hasAuthToken(): boolean {
    return Boolean(this.token);
  }

  private async runGraphQL<T = any>(query: string, variables: Record<string, unknown>): Promise<T> {
    const t = this.token;
    if (!t) {
      throw new Error('GitHub GraphQL requires an auth token');
    }
    const response = await this.request('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        ...this.headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`GitHub GraphQL Error: ${response.status} ${response.statusText} - ${errorBody}`);
    }

    const json = await response.json();
    if (json.errors?.some((error: { type?: string; message?: string }) =>
      error.type === 'RATE_LIMITED' || /rate limit/i.test(error.message || ''))) {
      throw new HttpError(429, 'GitHub has temporarily limited your account. Wait a few minutes before searching again.');
    }
    if (json.errors?.length) {
      throw new Error(`GitHub GraphQL Query Error: ${json.errors.map((e: any) => e.message).join('; ')}`);
    }
    return json.data as T;
  }

  /**
   * Single-call GraphQL Repo-First search: finds top matching repos and their recent unassigned open issues.
   */
  async searchReposWithIssuesGraphQL(repoQuery: string, repoCount = 12, issuesPerRepo = 20): Promise<NormalizedIssue[]> {
    const gql = `
      query SearchReposAndIssues($q: String!, $repoCount: Int!, $issuesPerRepo: Int!) {
        search(query: $q, type: REPOSITORY, first: $repoCount) {
          nodes {
            ... on Repository {
              nameWithOwner
              url
              stargazerCount
              primaryLanguage { name }
              repositoryTopics(first: 6) {
                nodes { topic { name } }
              }
              issues(first: $issuesPerRepo, states: OPEN, orderBy: { field: CREATED_AT, direction: DESC }, filterBy: { assignee: null }) {
                nodes {
                  databaseId
                  id
                  title
                  body
                  url
                  state
                  createdAt
                  updatedAt
                  comments { totalCount }
                  labels(first: 10) {
                    nodes { name }
                  }
                }
              }
            }
          }
        }
      }
    `;
    const data = await this.runGraphQL(gql, { q: repoQuery, repoCount, issuesPerRepo });
    const repos = data?.search?.nodes || [];
    const results: NormalizedIssue[] = [];

    for (const r of repos) {
      if (!r?.nameWithOwner) continue;
      const topics = (r.repositoryTopics?.nodes || []).map((t: any) => t?.topic?.name).filter(Boolean);
      const language = r.primaryLanguage?.name ?? null;
      const stars = typeof r.stargazerCount === 'number' ? r.stargazerCount : 0;

      for (const issue of r.issues?.nodes || []) {
        results.push({
          id: String(issue.databaseId ?? issue.id),
          url: issue.url,
          title: issue.title,
          body: (issue.body || '').slice(0, 1500),
          repoName: r.nameWithOwner,
          repoUrl: r.url || `https://github.com/${r.nameWithOwner}`,
          state: (issue.state || 'OPEN').toLowerCase(),
          isAssigned: false,
          labels: (issue.labels?.nodes || []).map((l: any) => l.name),
          createdAt: issue.createdAt,
          updatedAt: issue.updatedAt,
          commentsCount: issue.comments?.totalCount ?? 0,
          repoStars: stars,
          repositoryTopics: topics,
          language,
        });
      }
    }

    return results;
  }

  /**
   * Single-call GraphQL Direct Issue search with inline repository stars, language, and topics.
   */
  async searchDirectIssuesGraphQL(issueQuery: string, limit = 25): Promise<NormalizedIssue[]> {
    const gql = `
      query SearchDirectIssues($q: String!, $limit: Int!) {
        search(query: $q, type: ISSUE, first: $limit) {
          nodes {
            ... on Issue {
              databaseId
              id
              title
              body
              url
              state
              createdAt
              updatedAt
              assignees(first: 1) { totalCount }
              comments { totalCount }
              labels(first: 10) {
                nodes { name }
              }
              repository {
                nameWithOwner
                url
                stargazerCount
                primaryLanguage { name }
                repositoryTopics(first: 6) {
                  nodes { topic { name } }
                }
              }
            }
          }
        }
      }
    `;
    const data = await this.runGraphQL(gql, { q: issueQuery, limit });
    const nodes = data?.search?.nodes || [];
    const results: NormalizedIssue[] = [];

    for (const issue of nodes) {
      if (!issue?.repository?.nameWithOwner) continue;
      const r = issue.repository;
      results.push({
        id: String(issue.databaseId ?? issue.id),
        url: issue.url,
        title: issue.title,
        body: (issue.body || '').slice(0, 1500),
        repoName: r.nameWithOwner,
        repoUrl: r.url || `https://github.com/${r.nameWithOwner}`,
        state: (issue.state || 'OPEN').toLowerCase(),
        isAssigned: (issue.assignees?.totalCount ?? 0) > 0,
        labels: (issue.labels?.nodes || []).map((l: any) => l.name),
        createdAt: issue.createdAt,
        updatedAt: issue.updatedAt,
        commentsCount: issue.comments?.totalCount ?? 0,
        repoStars: typeof r.stargazerCount === 'number' ? r.stargazerCount : 0,
        repositoryTopics: (r.repositoryTopics?.nodes || []).map((t: any) => t?.topic?.name).filter(Boolean),
        language: r.primaryLanguage?.name ?? null,
      });
    }

    return results;
  }

  /**
   * Post a comment to a specific issue on GitHub
   */
  async postComment(owner: string, repo: string, issueNumber: number, body: string): Promise<{ commentId: string, url: string }> {
    const t = this.token;
    if (!t) {
      throw new Error('Cannot post comment without a GITHUB_TOKEN configured.');
    }

    const url = `${githubIssuePath(owner, repo, issueNumber)}/comments`;
    
    const response = await this.request(url, {
      method: 'POST',
      headers: this.headers,
      signal: AbortSignal.timeout(15000),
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

  async fetchJson(path: string): Promise<any> {
    const response = await this.request(`https://api.github.com${path}`, { headers: this.headers, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`GitHub API Error: ${response.status}. Please reconnect GitHub or try again later.`);
    return response.json();
  }
  async viewer(): Promise<{id:number;login:string}> { return this.fetchJson('/user'); }
  async pullRequest(owner: string,repo: string,number: number) {
    githubIssuePath(owner,repo,number);
    return this.fetchJson(`/repos/${owner}/${repo}/pulls/${number}`);
  }
  async issueFacts(owner: string,repo: string,number: number) {
    githubIssuePath(owner,repo,number);
    return this.fetchJson(`/repos/${owner}/${repo}/issues/${number}`);
  }
  async fetchSnapshot(owner: string, repo: string, issueNumber: number, trackedIssueId: string): Promise<GitHubSnapshot> {
    const raw=await this.issueFacts(owner,repo,issueNumber);
    const comments=await this.fetchIssueComments(owner,repo,issueNumber);
    return {trackedIssueId,githubIssueUrl:raw.html_url,state:raw.state,stateReason:raw.state_reason||null,
      assignees:(raw.assignees||[]).map((a:any)=>a.login),comments,relatedPullRequests:[]};
  }

}

/** Every user-facing read uses the caller's token; there is no operator-token fallback. */
export function createGitHubClient(req: Request): GitHubAdapter {
  const token = req.headers.get('x-github-token')?.trim();
  if (!token) {
    throw new HttpError(401, 'Unauthorized: Reconnect GitHub to continue with your own account.');
  }
  return new GitHubAdapter(token);
}

/** Writes also require the caller token, even on installations with legacy shared-token settings. */
export function createUserGitHubWriteClient(req: Request): GitHubAdapter {
  return createGitHubClient(req);
}
