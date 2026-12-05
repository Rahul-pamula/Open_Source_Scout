import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { HttpError, errorStatus } from '../_shared/httpError.ts'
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
    if (res.status === 'rejected' && res.reason instanceof HttpError) throw res.reason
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
      } catch (error) {
        if (error instanceof HttpError) throw error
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

const BEGINNER_LABELS = new Set([
  'good first issue',
  'good-first-issue',
  'documentation',
  'docs',
  'first-timers-only',
])
const INTERMEDIATE_LABELS = new Set([
  'help wanted',
  'help-wanted',
  'enhancement',
  'bug',
  'feature',
])

function filterIssuesForStage(issues: NormalizedIssue[], issueFilters: string | undefined): NormalizedIssue[] {
  const baseEligible = filterEngine.filterEligibleIssues(issues)
  const f = (issueFilters || '').toLowerCase()
  const needsFresh = f.includes('comments:0')
  const isBeginner = f.includes('good first issue')
  const isIntermediate = f.includes('help wanted')

  const filtered = baseEligible.filter((issue) => {
    if (needsFresh && (issue.commentsCount ?? 0) > 0) return false
    if (!isBeginner && !isIntermediate) return true
    const lowerLabels = (issue.labels || []).map((l) => l.toLowerCase())
    if (isBeginner) return lowerLabels.some((l) => BEGINNER_LABELS.has(l))
    return lowerLabels.some((l) => INTERMEDIATE_LABELS.has(l))
  })

  // Prefer issues opened within the last 60 days so old issues with recent bot/label edits don't crowd results
  const sixtyDaysAgo = Date.now() - 60 * 24 * 60 * 60 * 1000
  const recentlyOpened = filtered.filter((issue) => {
    const createdMs = new Date(issue.createdAt).getTime()
    return Number.isFinite(createdMs) && createdMs >= sixtyDaysAgo
  })
  return recentlyOpened.length > 0 ? recentlyOpened : filtered
}

async function runGraphQLSearch(
  gh: ReturnType<typeof createGitHubClient>,
  repoQueries: string[],
  directQuery: string | undefined,
  issueFilters: string | undefined,
  numericMinStars: number,
  limit: number,
): Promise<{ rawIssues: NormalizedIssue[]; eligibleIssues: NormalizedIssue[]; stage: 'repo-first' | 'direct' }> {
  const rawIssues: NormalizedIssue[] = []
  const eligible: NormalizedIssue[] = []
  const seenIds = new Set<string>()

  for (const rq of repoQueries) {
    const q = rq.includes('sort:') ? rq : `${rq} sort:updated-desc`
    const repoIssues = await gh.searchReposWithIssuesGraphQL(q, 12, 20)
    rawIssues.push(...repoIssues)
    const filtered = capIssuesPerRepo(filterIssuesForStage(repoIssues, issueFilters), 2)
    for (const issue of filtered) {
      if (!seenIds.has(issue.id)) {
        seenIds.add(issue.id)
        eligible.push(issue)
      }
    }
    if (eligible.length >= 4) break
  }

  const cappedRepoFirst = capIssuesPerRepo(eligible, 2)
  if (cappedRepoFirst.length > 0) {
    return { rawIssues, eligibleIssues: cappedRepoFirst, stage: 'repo-first' }
  }

  if (directQuery && directQuery.trim()) {
    const directRaw = await gh.searchDirectIssuesGraphQL(directQuery.trim(), Math.min(limit, 25))
    const directFiltered = filterEngine
      .filterEligibleIssues(directRaw)
      .filter((issue) => (numericMinStars > 0 ? (issue.repoStars ?? 0) >= numericMinStars : true))
    return {
      rawIssues: directRaw,
      eligibleIssues: capIssuesPerRepo(directFiltered, 2),
      stage: 'direct',
    }
  }

  return { rawIssues, eligibleIssues: [], stage: 'direct' }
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
    const numericMinStars = typeof minStars === 'number' && minStars > 0 ? minStars : 0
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

    let usedGraphQL = false
    if (gh.hasAuthToken()) {
      try {
        const gqlRes = await runGraphQLSearch(
          gh,
          repoQueries,
          typeof query === 'string' ? query : undefined,
          issueFilters,
          numericMinStars,
          limit,
        )
        rawIssues = gqlRes.rawIssues
        eligibleIssues = gqlRes.eligibleIssues
        searchStage = gqlRes.stage
        usedGraphQL = true
      } catch (gqlErr) {
        if (gqlErr instanceof HttpError) throw gqlErr
        console.warn('[search-function] GraphQL search failed, falling back to REST:', gqlErr)
      }
    }

    if (!usedGraphQL && repoQueries.length > 0) {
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
          if (repoErr instanceof HttpError) throw repoErr
          console.warn('[search-function] Repo-first REST stage query failed:', repoErr)
        }
      }
    }

    if (!usedGraphQL && eligibleIssues.length === 0 && typeof query === 'string' && query.trim()) {
      rawIssues = await gh.searchIssues(query.trim(), Math.min(limit, 25))
      const directEligible = capIssuesPerRepo(filterEngine.filterEligibleIssues(rawIssues), 2)
      const hydrated = await hydrateRepoMetadata(gh, directEligible, 8)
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
      status: errorStatus(error),
    })
  }
})
