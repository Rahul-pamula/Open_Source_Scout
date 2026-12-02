import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'
import { createGitHubClient } from '../_shared/github.ts'
import { filterEngine } from '../_shared/filter.ts'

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

    const { query, repoQuery, issueFilters, limit = 10 } = await req.json()
    if (!query && !repoQuery) {
      return new Response(JSON.stringify({ error: 'Missing "query" parameter in body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const gh = createGitHubClient(req)
    let rawIssues: Awaited<ReturnType<typeof gh.searchIssues>> = []
    let eligibleIssues: ReturnType<typeof filterEngine.filterEligibleIssues> = []
    let searchStage: 'repo-first' | 'direct' = 'direct'

    if (typeof repoQuery === 'string' && repoQuery.trim()) {
      try {
        const repos = await gh.searchRepositories(repoQuery.trim(), 12)
        if (repos.length > 0) {
          const repoMap = new Map(repos.map((r) => [r.fullName.toLowerCase(), r]))
          const filterSuffix =
            (typeof issueFilters === 'string' && issueFilters.trim()) ||
            'is:open is:issue no:assignee comments:0 sort:updated-desc'

          // Fit as many `repo:owner/name` qualifiers as cleanly fit under GitHub's 256-char query cap
          const selectedRepos: string[] = []
          let currentLen = filterSuffix.length
          for (const r of repos.slice(0, 8)) {
            const token = `repo:${r.fullName}`
            if (currentLen + token.length + 1 <= 245) {
              selectedRepos.push(token)
              currentLen += token.length + 1
            }
          }

          if (selectedRepos.length > 0) {
            const stage2Query = `${selectedRepos.join(' ')} ${filterSuffix}`.trim()
            const repoIssues = await gh.searchIssues(stage2Query, limit)
            const filteredRepoIssues = filterEngine.filterEligibleIssues(repoIssues)

            if (filteredRepoIssues.length > 0) {
              rawIssues = repoIssues
              eligibleIssues = filteredRepoIssues.map((issue) => {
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
              searchStage = 'repo-first'
            }
          }
        }
      } catch (repoErr) {
        console.warn('[search-function] Repo-first stage fell back to direct search:', repoErr)
      }
    }

    if (eligibleIssues.length === 0 && typeof query === 'string' && query.trim()) {
      rawIssues = await gh.searchIssues(query.trim(), limit)
      eligibleIssues = filterEngine.filterEligibleIssues(rawIssues)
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
