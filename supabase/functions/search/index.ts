import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'
import { createGitHubClient } from '../_shared/github.ts'
import { filterEngine } from '../_shared/filter.ts'

import type { NormalizedIssue, NormalizedRepo } from '../_shared/types.ts'

async function runRepoFirstSearch(
  gh: ReturnType<typeof createGitHubClient>,
  repoQuery: string,
  issueFilters: string | undefined,
  limit: number,
): Promise<{ rawIssues: NormalizedIssue[]; eligibleIssues: NormalizedIssue[] }> {
  const repos = await gh.searchRepositories(repoQuery.trim(), 12)
  if (repos.length === 0) return { rawIssues: [], eligibleIssues: [] }

  const repoMap = new Map<string, NormalizedRepo>(
    repos.map((r) => [r.fullName.toLowerCase(), r]),
  )
  const filterSuffix =
    (typeof issueFilters === 'string' && issueFilters.trim()) ||
    'is:open is:issue no:assignee comments:0 sort:updated-desc'

  const selectedRepos: string[] = []
  let currentLen = filterSuffix.length
  for (const r of repos.slice(0, 8)) {
    const token = `repo:${r.fullName}`
    if (currentLen + token.length + 1 <= 245) {
      selectedRepos.push(token)
      currentLen += token.length + 1
    }
  }

  if (selectedRepos.length === 0) return { rawIssues: [], eligibleIssues: [] }

  const stage2Query = `${selectedRepos.join(' ')} ${filterSuffix}`.trim()
  const rawIssues = await gh.searchIssues(stage2Query, limit)
  const filteredRepoIssues = filterEngine.filterEligibleIssues(rawIssues)

  const eligibleIssues = filteredRepoIssues.map((issue) => {
    const repoMeta = repoMap.get(issue.repoName.toLowerCase())
    return repoMeta
      ? {
          ...issue,
          repoStars: repoMeta.stars,
          repositoryTopics: repoMeta.topics,
          language: repoMeta.language ?? issue.language,
        }
      : issue
  })

  return { rawIssues, eligibleIssues }
}

async function hydrateRepoMetadata(
  gh: ReturnType<typeof createGitHubClient>,
  issues: NormalizedIssue[],
  maxRepos = 12,
): Promise<NormalizedIssue[]> {
  const uniqueRepos = Array.from(new Set(issues.map((i) => i.repoName).filter(Boolean))).slice(
    0,
    maxRepos,
  )
  const entries = await Promise.all(
    uniqueRepos.map(async (fullName) => {
      const [owner, repo] = fullName.split('/')
      if (!owner || !repo) return [fullName.toLowerCase(), null] as const
      try {
        const meta = await gh.fetchRepositoryMeta(owner, repo)
        return [fullName.toLowerCase(), meta] as const
      } catch {
        return [fullName.toLowerCase(), null] as const
      }
    }),
  )
  const metaMap = new Map<string, NormalizedRepo | null>(entries)
  return issues.map((issue) => {
    const meta = metaMap.get(issue.repoName.toLowerCase())
    return meta
      ? {
          ...issue,
          repoStars: meta.stars,
          repositoryTopics: meta.topics,
          language: meta.language ?? issue.language,
        }
      : issue
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Require authentication (even for search, to prevent abuse of the backend)
    await requireAuth(req)

    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const { query, repoQuery, fallbackRepoQuery, issueFilters, minStars = 0, limit = 10 } = await req.json()
    if (!query && !repoQuery) {
      return new Response(JSON.stringify({ error: 'Missing "query" parameter in body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const gh = createGitHubClient(req)
    let rawIssues: NormalizedIssue[] = []
    let eligibleIssues: NormalizedIssue[] = []
    let searchStage: 'repo-first' | 'direct' = 'direct'

    const repoQueries = [repoQuery, fallbackRepoQuery].filter(
      (q): q is string => typeof q === 'string' && q.trim().length > 0,
    )

    for (const rq of repoQueries) {
      try {
        const stageResult = await runRepoFirstSearch(gh, rq, issueFilters, limit)
        if (stageResult.eligibleIssues.length > 0) {
          rawIssues = stageResult.rawIssues
          eligibleIssues = stageResult.eligibleIssues
          searchStage = 'repo-first'
          break
        }
      } catch (repoErr) {
        console.warn('[search-function] Repo-first stage query failed, trying next:', repoErr)
      }
    }

    if (eligibleIssues.length === 0 && typeof query === 'string' && query.trim()) {
      rawIssues = await gh.searchIssues(query.trim(), limit)
      const directEligible = filterEngine.filterEligibleIssues(rawIssues)
      const hydrated = await hydrateRepoMetadata(gh, directEligible, 15)
      const numericMinStars = typeof minStars === 'number' && minStars > 0 ? minStars : 0
      eligibleIssues =
        numericMinStars > 0
          ? hydrated.filter((issue) => (issue.repoStars ?? 0) >= numericMinStars)
          : hydrated
      searchStage = 'direct'
    }

    return new Response(JSON.stringify({
      meta: {
        total_fetched: rawIssues.length,
        total_eligible: eligibleIssues.length,
        filtered_out: Math.max(0, rawIssues.length - eligibleIssues.length),
        stage: searchStage,
      },
      data: eligibleIssues
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error: any) {
    console.error('[search-function] Error:', error)
    return new Response(JSON.stringify({ error: error.message || 'Internal Server Error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
