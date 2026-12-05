# Troubleshooting

## Sign-in returns to the wrong page

Use the sign-in link on the environment you intend to use. Development lives under `/gitpick/dev/`; production lives under `/gitpick/`. Each has a separate Supabase project. After cancelling GitHub consent, use **Back to sign in**.

If the profile cannot load, choose **Try again**. Do not recreate your profile to work around a temporary network error.

Initial setup appears only when your account has no saved profile. Clearing your bio in **Profile & Settings** does not restart onboarding. Settings requires at least one skill before saving; a preset or a custom skill counts. Removing every skill shows an inline error and leaves the saved profile unchanged. Older profiles with no skills can still open Settings and add one without repeating setup. If you have already saved a profile and still see setup, check that you are using the same account and environment, then reload the application.

## GitHub asks me to reconnect

Your Supabase session and your GitHub access token have different lifetimes. GitPick preserves the GitHub connection across normal session refreshes and mobile tab reopening. If the token is missing, expired, or revoked, use **Reconnect GitHub** in Discovery with the same account; your saved profile and issues remain intact. Clearing browser storage or using private browsing can require reconnecting. GitPick verifies that the token belongs to your sign-in identity before posting or verifying contributions.

## A comment request failed or timed out

Open Saved, expand the issue, and choose **Check GitHub**. Do not repeatedly send the same request. The original comment may have succeeded even if your browser never received the response. An unresolved server reservation stays locked to prevent duplicates.

## Discovery is slow or empty

Wait for the current request to finish. GitHub rate limits and cold backend starts affect response time. Try a broader repository preference or fewer language constraints. Empty results do not mean your profile was lost.

## My issue does not move to Merged

Link the PR you authored in the same repository, then check GitHub. Closing an issue without evidence of your merged PR is insufficient. If you mark it merged yourself, GitPick labels that progress as user-tracked.

## Documentation looks out of date

The current production guide is [GitPick Docs](https://rahul-pamula.github.io/gitpick/docs). Old `Open_Source_Scout` links are no longer the application address. Dev lives under `/gitpick/dev/docs`.

Reload an already-open tab after a release. If it still shows old content, compare a fresh private window and include the exact URL in your report. A successful release workflow can precede the separate Pages publication step; maintainers should check both.

## Reporting a bug

Include the environment, page, steps, expected behavior, and exact error text. Remove email addresses, tokens, private repository names, and other personal data from screenshots. Never paste an authorization header or Supabase service key into an issue.
