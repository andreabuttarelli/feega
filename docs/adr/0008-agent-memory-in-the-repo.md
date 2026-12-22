# 0008 Agent memory lives in the repo, with no cloud store

## Status

Accepted for the repo copy, 2026-12-20. The cloud mirror below is Proposed and not built.

## Context

Agents lost what they learned when a chat ended. A shared team needs the same notes in front of every agent, whoever runs it, whichever machine it runs on.

The project already travels through git (`.feega/agents`, `.feega/variants`), and in Host mode (ADR 0004) the host is the single writer of the project folder.

## Decision

1. **The files are the store.** `.feega/MEMORY.md` for every agent, `.feega/agents/<slug>/MEMORY.md` for one, `.feega/memory-log.jsonl` for the history. Plain markdown and json lines, readable and editable by hand, reviewed in pull requests.
2. **Team sync is git.** `.feega/.gitattributes` marks `MEMORY.md` and the log as `merge=union`, so notes two people add on two branches merge without a conflict. A test with two clones and a real merge holds it.
3. **Host mode needs nothing more.** Agents run on the host and write through the host (`feega_memory` to the bridge to the host's project folder, never to an agent worktree). A guest sees the same file because there is one file. Guests edit it through the host, which is the single writer (ADR 0001).
4. **Feega Cloud sandboxes** clone the repo, so memory arrives with the clone and leaves with the commit or pull request that Cloud already pushes. A sandbox that is discarded before a push loses only what was never committed, like any other edit.
5. **The raw transcripts do not sync.** `.feega/chats/` is ignored by git: transcripts hold tool output and personal messages. They stay on the machine that ran the chat.

## Consequences

- Memory is as shared as the branch it is committed to. An agent on a feature branch sees the notes of that branch.
- Two people who rewrite the same note on two branches can leave both versions after a union merge. The next reader of the file sees both lines and can delete one.
- The ownership rule (an agent changes only the notes it wrote and that are still as it wrote them) is replayed from the log, so the log must travel with the notes. It does: same folder, same merge rule.

## Proposed, not built: a cloud mirror

A copy of the memory in the Feega account (a table with `org_id`, scope, agent, text, `updated_at`, RLS with `auth_org_ids()`) would let the web app show and edit memory with no sandbox running, and share one org memory across several repos.

Build it only when one of these is asked for:

- the dashboard at `oh.feega.app/app` has to show or edit memory while no host or sandbox is up;
- a team wants notes shared across repositories (an org memory, not a project memory);
- a Cloud sandbox must keep memory across discarded sandboxes without a commit.

If built, the repo files stay the source of truth. The table would be a mirror written by the host on every change, with the log's change id as the idempotency key, and a pull on host start. New migration, service-role use declared in `service-role-uses.ts`, types generated. Not part of this work.
