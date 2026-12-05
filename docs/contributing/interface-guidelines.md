# Interface guidelines

Discovery is a comparison surface: keep the full issue card, labels, repository context, and relevance explanation visible.

Contribution stages are a work list: show title, repository, stage, and updated date in compact rows. Reveal links, status controls, PR linking, and contribution notes only when the row expands. Use one shared implementation and stage classifier so counts agree with displayed records.

Saved is separate from Claimed. Only uncertain requests need a recovery explanation, inside their details. Avoid a full-page warning banner for normal bookmarks. Individual comment requests are reviewed before posting; the main work list has no bulk auto-claim control.

Rows and groups use native buttons with expansion state. Search, sorting, and grouping have accessible labels. Mobile rows retain the issue and repository, with secondary details available on expansion. Loading, empty, filtered-empty, and request-error states are distinct.

## Match detail to the task

Discovery helps someone decide what to investigate. Keep the comparison signals visible. Contribution lists help someone resume work; keep repeated metadata compact and show detailed actions on expansion.

Use a single stage classifier for badges, counts, and filtered rows. An uncertain comment belongs to the affected contribution, with a recovery action next to it. Do not make ordinary saved bookmarks look like failures.

## Use honest action labels

- **Save** is a private operation.
- **Review & request** opens the exact draft before submission.
- **Check GitHub** reads external evidence without posting.
- **Drop issue** retains a contribution for restoration.
- Manual progress must remain distinguishable from verified GitHub state.

The request panel contains the issue title, a GitHub discussion link, and one editable public comment. Do not duplicate the GitHub description or invoke AI on open. Interview preparation belongs only in an expanded Merged row, behind an explicit disclosure, and uses a free notes outline rather than generated achievement claims.

Give each view a clear next action. Keep irreversible or public actions explicit, and preserve recoverable state when a request fails.

## Cover the full interaction

Use native buttons and links, visible keyboard focus, labels for icon controls, and `aria-expanded` for disclosure controls. A dialog must manage focus and restore it when closed. Do not use color alone to convey progress or errors.

Test narrow screens with long repository names, code examples, and empty results. Scroll wide tables or code blocks within their own container. Loading, no data, filtered-empty, and failed requests need different explanations and next steps.

## Keep the brand consistent

Use the shared `Brand` component for the mascot and wordmark. Keep logo proportions, spacing, and typography consistent across the public site, application, and documentation. Prefer the existing icon and color system over one-off assets.

For documentation, use descriptive titles, a readable article width, clear section anchors, and examples that can be copied without exposing credentials. Navigation should describe reader tasks rather than internal version names.
