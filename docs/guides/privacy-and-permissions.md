# Privacy and GitHub permissions

## Sign-in and access

GitPick uses GitHub sign-in through Supabase. Your profile and contribution records are protected by database ownership policies. Operational telemetry is not readable by browser users.

GitHub’s `public_repo` scope permits more public-repository operations than commenting alone. GitPick uses your token to post comments you review and submit. Read the consent screen and grant access only if you are comfortable with that scope.

## What gets posted

Saving, searching, opening details, checking GitHub, and moving an issue between stages do not post a comment. GitPick adds an invisible request marker to comments it submits so it can recover uncertain requests safely.

## Keep your account safe

Service credentials stay on the backend. Do not share tokens, put secrets into your profile, or include them in bug reports. To revoke GitHub access, use GitHub Settings → Applications. Revoking access does not erase your existing public comments.

For a private vulnerability report, use the repository’s security reporting instructions instead of a public issue.

## Understand stored data

GitPick stores your profile, contribution records, notes links, and request evidence. Your repository comments remain public on GitHub. Access policies protect owned records; they do not make a public GitHub comment private.

Your GitHub connection token is stored in your browser alongside the persistent sign-in session, scoped to your account and Supabase project. This keeps mobile tab reopening from losing the connection. Signing out clears the active connection; switching accounts never reuses another account's token. Browser storage restrictions can limit persistence, and revoked GitHub access still requires reconnecting.

Retired application records are preserved in a backend-only archive. A self-service data export/deletion workflow and archive retention policy are still planned. Revoking GitHub OAuth access does not itself delete your GitPick records or public GitHub comments.

Read the [security model](../reference/security.md) for technical boundaries and the [roadmap](../project/roadmap.md) for account-lifecycle work.
