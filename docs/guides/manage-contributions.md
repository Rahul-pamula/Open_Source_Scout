# Manage your contributions

Your pipeline is a compact work list. Open a row for the issue's links, evidence, and actions; keep it collapsed when you only need the title, repository, stage, and last update.

## Understand each stage

| Stage    | Meaning                                                     | Typical next step                             |
| -------- | ----------------------------------------------------------- | --------------------------------------------- |
| Saved    | Private shortlist, including requests awaiting confirmation | Review a request or check an uncertain result |
| Claimed  | A request was sent, or progress was marked manually         | Wait for the maintainer; check assignment     |
| Assigned | Assignment verified on GitHub or marked by you              | Work on the issue and link your PR            |
| Review   | Your contribution is ready for review                       | Respond to feedback and check the linked PR   |
| Merged   | Merge verified from a linked PR or marked by you            | Record contribution notes                     |
| Dropped  | Work you have set aside                                     | Restore to Saved if you return to it          |

Discovery contains recommendations outside your saved pipeline. Saving an issue does not reserve it with the maintainer.

## Organize the list

Search by title or repository. Group by repository when working across projects, and sort by recent updates or title. Groups can be collapsed. These controls change the view, not your records.

The row and its expand control are keyboard-accessible. Relevant actions appear inside the expanded row; notes belong in Merged, and PR linking belongs in Assigned or Review.

## Recover an uncertain request

If a request times out, the GitHub comment may still have been posted. Open Saved, expand the issue, and choose **Check GitHub**. This reads the conversation and request evidence without posting again.

If confirmation is found, tracking updates. If it is not found, the outcome remains unresolved and duplicate submission is blocked. Inspect the actual thread; changing your draft will not bypass that reservation.

Recovery checks up to 500 comments. Older requests without a recorded comment ID or marker may not be recoverable automatically.

## Link and verify a pull request

In Assigned or Review, enter the full URL of a PR you authored in the same repository. GitPick checks the author, repository, and PR state. It does not automatically discover every PR linked to an issue.

Use **Check GitHub** for a specific contribution. The header's **Sync GitHub** checks up to five saved/active issues per batch, prioritizing older updates. It is not a continuous background guarantee.

## Distinguish manual and verified progress

You can mark progress yourself when you need to keep your work organized. The row distinguishes user-tracked changes from GitHub-verified evidence. Closing an issue is not enough to establish that your PR merged.

## Drop, restore, and keep notes

**Drop issue** retains the record in Dropped. **Restore to saved** brings it back to your shortlist without submitting another comment.

In Merged, expand a contribution and choose **Prepare interview notes** for an outline covering the problem, your changes, trade-offs, tests, and actual results. **Copy notes template** copies the outline with the issue and PR links. Fill it in using your own evidence, then attach an HTTP(S) document link. No AI request or token usage is involved. Check that the linked document's sharing permissions match your intent.

For the underlying state mapping, see [Contribution lifecycle](../reference/contribution-lifecycle.md).
