# Connect your own backend

The hosted GitPick application is ready to use. Bring Your Own Backend (BYOB) is optional and intended for people who maintain their own Supabase project.

1. Create a Supabase project and apply all migrations from the repository in timestamp order.
2. Deploy the Edge Functions from the same commit as your frontend.
3. Enable GitHub OAuth in Supabase and configure the GitHub OAuth application callback as `https://YOUR_PROJECT.supabase.co/auth/v1/callback`.
4. Set the Supabase Site URL to your frontend’s directory URL. Allow that URL and its `?auth_callback=1` callback, plus its app routes.
5. On GitPick’s sign-in page, expand **Bring Your Own Backend** and enter your project’s HTTPS URL and public anon key.

Never enter a service-role key in the browser. The URL and public key are saved locally in that browser. Your backend needs its own server secrets for any AI features you enable.

The frontend is static and works on GitHub Pages. Supabase continues to run the database and API. No separate frontend host is required.
