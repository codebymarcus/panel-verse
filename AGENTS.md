# Comic Reader project instructions

## Starting and finishing work

At the start of each new conversation, read [PROGRESS.md](PROGRESS.md) and check the current branch, working tree and recent commits. Follow the linked plan for the active task. Use the tracker for task status and the plan for requirements and acceptance checks. Some plan checkboxes predate the tracker.

When the user says “proceed to the next task”, resume any unfinished roadmap task first. Otherwise start the next pending task in the tracker. Respect skipped and deferred work, including lettered task numbers such as 17a. Follow any explicit change of priority from the user.

Keep PROGRESS.md current in the same change as the work it describes. Update the checkpoint, task status, next action and verification results after each task, release or change of direction. Record extra enhancements separately so they do not advance the roadmap. If interrupted, note what remains, blockers and the next concrete step. Reconcile stale entries with the repository before continuing.

Summarize completed work, what the user can test and the next task. Distinguish local commits, pushes, tags and merges. Verify the target repository and account before publishing. A previous push request does not authorize future pushes or merges.

Include steps for testing completed work in the platform when available. If the feature has no user interface yet, explain how to verify it and when platform testing will be possible.

## Versioning and releases

These instructions apply across all phases. For every task, consider whether the change affects users and record those changes under Unreleased in [CHANGELOG.md](CHANGELOG.md). Group related changes into releases. Routine task commits do not each require a version bump.

For every version bump, complete the [release checklist](README.md#release-checklist). Keep the extension and npm versions in sync, include a dated changelog entry in the release commit, and create a matching annotated Git tag on that commit. Report the version, tag and verification results. Leave tags local unless the user explicitly requests a push.
