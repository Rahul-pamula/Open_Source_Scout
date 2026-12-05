# Release to GitHub Pages

GitPick uses separate frontend and backend tags for Dev and Production. Merging into `main` alone does not release Production. GitHub Pages is the frontend host; Supabase runs Auth, the database, and Edge Functions.

## Environments

| Environment | Frontend                                      | Supabase project       |
| ----------- | --------------------------------------------- | ---------------------- |
| Dev         | `https://rahul-pamula.github.io/gitpick/dev/` | `mckgfmdikscqzylqgxwv` |
| Production  | `https://rahul-pamula.github.io/gitpick/`     | `sskncjaaiuexwsdkmjpf` |

Project references and public anon keys identify an environment. Service credentials and database passwords must remain in protected backend or CI configuration.

## 1. Prepare a reviewed change

Branch from `main`, implement the change, and run the [local checks](testing.md). Open a PR with the problem, resulting behavior, relevant validation, and material limitations. Never push directly to `main`.

## 2. Deploy Dev

Select the next unused tag for each changed component. Replace `NEXT` in these examples before running them. Push each tag separately so both release workflows trigger.

```bash
git tag dev-be-v0.1.NEXT
git push origin dev-be-v0.1.NEXT
```

```bash
git tag dev-fe-v0.1.NEXT
git push origin dev-fe-v0.1.NEXT
```

Only tag the backend when it changes. Backend deployment applies migrations, runs database suites, and deploys functions. Frontend deployment tests and builds the application, then publishes the `/dev/` directory.

## 3. Verify the published artifact

Wait for both the release workflow and the subsequent **pages build and deployment** workflow to finish. Test the actual Dev URL, including a direct docs URL and a refreshed application route. Check that OAuth points to Dev Supabase.

An already-open browser tab continues running its loaded JavaScript. Reload it to load the new release. If content still looks old, verify the exact URL and compare a fresh browser session before assuming the new build failed.

## 4. Merge and release Production

Once CI passes and Dev is verified, squash-merge the PR and update local `main`. Production tags must reference `main`. Push backend and frontend tags separately, deploying a compatible backend before the frontend when necessary.

```bash
git tag prod-be-v0.1.NEXT
git push origin prod-be-v0.1.NEXT
```

```bash
git tag prod-fe-v0.1.NEXT
git push origin prod-fe-v0.1.NEXT
```

Wait for Pages publication again, then verify Production and ensure Dev still works.

## Recover a release

For a frontend regression, release a known-good compatible tree through the same branch, Dev verification, and tag process. Do not force-move an existing release tag. Database recovery needs a reviewed forward migration or an explicit restore plan; reverting application code does not undo schema changes.

The executable workflow is [release-tags.yml](../../.github/workflows/release-tags.yml).
