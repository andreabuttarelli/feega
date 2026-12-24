# Carry-on: work follows the person (0.9.2)

Work moves between computer, Cloud and phone without a manual step. One flag, `CARRY_ON`, off until the owner turns it on at release.

## Refs

- Cloud keeps `refs/feega/autosave/<slug>-<id8>` (exists).
- Computer writes `refs/feega/carry/<person8>-<place8>`: one per person and place, same family, never a branch.
- Opening reads three sources and picks the newest work: branch tip, Cloud autosave ref, computer carry ref.

## Computer to GitHub

- Desktop, npx and extension snapshot the working state of a team project with GitHub connected, a few seconds after things settle and on close.
- Snapshot: a private index file `.git/feega-carry-index` (`GIT_INDEX_FILE`), `read-tree HEAD` once, then `add -A` and `write-tree`, `commit-tree`, push the ref. The person's index, HEAD, stash and working tree are never touched. No hooks (`commit-tree` runs none), no CI (`[skip ci]` and refs outside `refs/heads` and `refs/pull`).
- Same saved table and secret hold-back as Cloud (`project-paths.ts`, `secrets.ts`). Files the person's `.gitignore` ignores never go. Submodules and LFS pointers are skipped with a plain note.
- Measured on this monorepo (9,123 files): 81 ms wall with the private index warm, 0.7 s the first time. Budget under 300 ms CPU in the background, so the first run is niced and later ones are incremental.

## Opening and bringing in

- Cloud and phone start from the newest source. Newer work elsewhere is brought in by the three-way merge of `start-point.ts` (exists).
- On the computer: "You worked in Cloud, bring it here?" with the changed files in plain words, one click, one undo. Never silent. The undo is a record written before the bring-in (the files' previous content as a commit under `refs/feega/undo/`).
- If the working tree has other edits, only clean merges are applied; the rest stay as they are and are listed.
- Same file changed in two places: both kept, side by side, "keep this one". Reuse the before/after component if it fits.
- Boards and flows (JSON plus images) merge by element or board when safe; otherwise both stay as two boards with clear names ("Home (Cloud)", "Home (this computer)").

## Consent

- First time: one plain sentence, then a switch per project.
- Private repository: allowed. Public repository: warn that hidden refs of a public repo are readable by anyone; default OFF there.

## Several people

- Copies are per person (`<person8>`). Nobody gets another's unfinished work unless it is shared (a share writes it to the branch).

## Who signs the write from a computer

Recommendation: the team's GitHub app through our server. The computer sends the tree objects to our API with the person's Feega sign-in; the server writes blobs, commit and ref as it already does for Cloud (`github-write.ts`).
- One identity and one permission model; no credential helper, SSH agent or 2FA prompt to depend on; the ref is always the right name and namespace.
- Revocation is the team's, not each laptop's. A person's own git credentials may not allow ref writes, or may be absent.
- Cost: bytes go through our server (cap per snapshot, send only blobs the server lacks, by hash). Fallback when offline: queue, send later.

## Never lose anything: tests on real git repositories

Every pair (computer, Cloud, phone); offline then online; two computers; the person rebasing or force pushing; branch switched; huge repo timing; Windows paths; submodules and LFS skipped with a note; an undo record before every bring-in.

## Order of small PRs

1. `CARRY_ON` flag and ref naming (`carry-ref.ts`), pure, tests.
2. Snapshot writer (private index) in a package with no app imports; real git tests; timing test.
3. Server route to receive a snapshot (team GitHub app signs).
4. Start point reads the carry ref (three sources).
5. Bring-in with undo record, clash view, consent switch.
