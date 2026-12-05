# Connect your own backend

The hosted GitPick application is ready to use. Bring Your Own Backend (BYOB) is optional and intended for people who maintain their own Supabase project.

## Provision a compatible backend

Use a separate project you control and a known GitPick commit. You need the Supabase CLI for migrations and function deployment, and access to GitHub OAuth application settings. Keep server secrets outside the browser.

1. Create a Supabase project and apply all migrations from the repository in timestamp order.
2. Deploy the Edge Functions from the same commit as your frontend.
3. Enable GitHub OAuth in Supabase and configure the GitHub OAuth application callback as `https://YOUR_PROJECT.supabase.co/auth/v1/callback`.
4. Set the Supabase Site URL to your frontend’s directory URL. Allow that URL and its `?auth_callback=1` callback, plus its app routes.
5. On GitPick’s sign-in page, expand **Bring Your Own Backend** and enter your project’s HTTPS URL and public anon key.

Never enter a service-role key in the browser. The URL and public key are saved locally in that browser. Your backend needs its own server secrets for any AI features you enable.

The frontend is static and works on GitHub Pages. Supabase continues to run the database and API. No separate frontend host is required.

## Verify the connection

After saving the URL and public key, the application reloads to initialize the client for that project. Sign in with the GitHub OAuth application configured on your backend. A hosted GitPick account does not automatically transfer its data to your separate Supabase project.

Check a private save and a pipeline read before attempting an external write. Confirm that Auth returns to the same frontend directory and that the backend uses the same schema and Edge Function contracts as the frontend.

## Operate your installation

You are responsible for applying compatible updates, database backups, provider quotas, and your backend's credentials. Test migrations in a separate environment first. AI features also need the provider configuration required by the deployed functions; see the repository's `supabase/.env.example` for variable names.

For deployment sequencing and environment boundaries, see [Releases](../contributing/releases.md). For an auth failure, start with [Troubleshooting](../guides/troubleshooting.md).
