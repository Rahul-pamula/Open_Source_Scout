# Privacy and GitHub permissions

GitPick uses GitHub sign-in through Supabase. Your profile and contribution records are protected by database ownership policies. Operational telemetry is not readable by browser users.

GitHub’s `public_repo` scope permits more public-repository operations than commenting alone. GitPick uses your token to post comments you review and submit. Read the consent screen and grant access only if you are comfortable with that scope.

Saving, searching, opening details, checking GitHub, and moving an issue between stages do not post a comment. GitPick adds an invisible request marker to comments it submits so it can recover uncertain requests safely.

Service credentials stay on the backend. Do not share tokens, put secrets into your profile, or include them in bug reports. To revoke GitHub access, use GitHub Settings → Applications. Revoking access does not erase your existing public comments.

For a private vulnerability report, use the repository’s security reporting instructions instead of a public issue.
