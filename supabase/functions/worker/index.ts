import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createUserGitHubWriteClient } from '../_shared/github.ts'
import { verifyGitHubIdentity } from '../_shared/pipelineRecovery.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'
import { getSecret } from '../_shared/secrets.ts'
import { autonomousWorker } from '../_shared/worker.ts'

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const user = await requireAuth(req)
    const userId = user.id
    const githubClient = createUserGitHubWriteClient(req)
    await verifyGitHubIdentity(githubClient, user)
    const authHeader = req.headers.get('Authorization')!

    let body: Record<string, unknown> = {}
    try {
      body = await req.json()
    } catch {
      body = {}
    }

    const rawCount = Number(body?.count)
    const processCount = Number.isFinite(rawCount)
      ? Math.min(Math.max(Math.trunc(rawCount), 1), 5)
      : 5

    // Always load profile from public.users under the caller's RLS session rather than trusting req.json()
    const supabaseUrl = getSecret('SUPABASE_URL')
    const supabaseAnonKey = getSecret('SUPABASE_ANON_KEY')
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: profile, error: profileError } = await userClient
      .from('users')
      .select('id, bio, skills, github_handle, experience_level, custom_comment_enabled, custom_comment_text')
      .eq('id', userId)
      .maybeSingle()

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: 'User profile not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const runPromise = autonomousWorker
      .runWorker(authHeader, userId, profile, processCount, githubClient)
      .catch((err) => {
        console.error('[worker-function] Unhandled Error:', err)
      })

    const runtime = (globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }).EdgeRuntime
    if (runtime) runtime.waitUntil(runPromise)
    else await runPromise

    return new Response(JSON.stringify({ message: 'Worker triggered successfully' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error: any) {
    console.error('[worker-function] Error:', error)
    const msg = error?.message || 'Internal Server Error'
    const isAuthError =
      msg.includes('Missing Authorization header') || msg.includes('Unauthorized')
    return new Response(
      JSON.stringify({ error: isAuthError ? 'Unauthorized' : 'Internal Server Error' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: isAuthError ? 401 : 500,
      },
    )
  }
})
