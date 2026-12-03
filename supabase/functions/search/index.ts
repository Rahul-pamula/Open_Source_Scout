import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'
import { createGitHubClient } from '../_shared/github.ts'
import { filterEngine } from '../_shared/filter.ts'

import type { NormalizedIssue, NormalizedRepo } from '../_shared/types.ts'

function capIssuesPerRepo(issues: NormalizedIssue[], maxPerRepo = 2): NormalizedIssue[] {
  const repoCounts = new Map<string, number>()
  const capped: NormalizedIssue[] = []
  for (const issue of issues) {
    const key = (issue.repoName || '').toLowerCase()
    const count = repoCounts.get(key) ?? 0
    if (count < maxPerRepo) {
      repoCounts.set(key, count + 1)
      capped.push(issue)
    }
  }
  return capped
}

function buildRepoChunks(repos: NormalizedRepo[], filterSuffix: string, chunkSize = 4, maxChunks = 2): string[] {
  const chunks: string[] = []
  const cappedRepos = repos.slice(0, chunkSize * maxChunks)
  for (let i = 0; i < cappedRepos.length; i += chunkSize) {
    const slice = cappedRepos.slice(i, i + chunkSize)
    const selectedRepos: string[] = []
    let currentLen = filterSuffix.length
    for (const r of slice) {
      const token = `repo:${r.fullName}`
      if (currentLen + token.length + 1 <= 245) {
        selectedRepos.push(token)
        currentLen += token.length + 1
      }
    }
    if (selectedRepos.length > 0) {
      chunks.push(`${selectedRepos.join(' ')} ${filterSuffix}`.trim())
    }
  }
  return chunks
}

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

  const chunks = buildRepoChunks(repos, filterSuffix, 4, 2)
  if (chunks.length === 0) return { rawIssues: [], eligibleIssues: [] }

  // Query repo chunks in parallel so one high-volume repo cannot monopolize a single search page.
  const perChunkLimit = Math.min(15, Math.max(10, Math.ceil(limit / chunks.length)))
  const chunkResults = await Promise.allSettled(
    chunks.map((stage2Query) => gh.searchIssues(stage2Query, perChunkLimit)),
  )

  const rawIssues: NormalizedIssue[] = []
  const seenIds = new Set<string>()
  for (const res of chunkResults) {
    if (res.status !== 'fulfilled') continue
    for (const issue of res.value) {
      if (!seenIds.has(issue.id)) {
        seenIds.add(issue.id)
        rawIssues.push(issue)
      }
    }
  }

  const filteredRepoIssues = filterEngine.filterEligibleIssues(rawIssues)
  const hydrated = filteredRepoIssues.map((issue) => {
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

  return { rawIssues, eligibleIssues: capIssuesPerRepo(hydrated, 2) }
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

    const repoQueries = Array.from(
      new Set(
        [repoQuery, fallbackRepoQuery]
          .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
          .map((q) => q.trim()),
      ),
    )

    if (repoQueries.length > 0) {
      const stageResults = await Promise.allSettled(
        repoQueries.map((rq) => runRepoFirstSearch(gh, rq, issueFilters, limit)),
      )

      const mergedRaw: NormalizedIssue[] = []
      const mergedEligible: NormalizedIssue[] = []
      const seenIds = new Set<string>()

      for (const res of stageResults) {
        if (res.status !== 'fulfilled') {
          console.warn('[search-function] Repo-first stage query failed:', res.reason)
          continue
        }
        mergedRaw.push(...res.value.rawIssues)
        for (const issue of res.value.eligibleIssues) {
          if (!seenIds.has(issue.id)) {
            seenIds.add(issue.id)
            mergedEligible.push(issue)
          }
        }
        // If the primary query alone yielded plenty of diverse issues, no need to dilute with fallback
        if (mergedEligible.length >= 8) break
      }

      if (mergedEligible.length > 0) {
        rawIssues = mergedRaw
        eligibleIssues = capIssuesPerRepo(mergedEligible, 2)
        searchStage = 'repo-first'
      }
    }

    if (eligibleIssues.length === 0 && typeof query === 'string' && query.trim()) {
      rawIssues = await gh.searchIssues(query.trim(), Math.min(limit, 25))
      const directEligible = capIssuesPerRepo(filterEngine.filterEligibleIssues(rawIssues), 2)
      const hydrated = await hydrateRepoMetadata(gh, directEligible, 8)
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
