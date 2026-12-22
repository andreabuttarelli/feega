# 0007 View functions: run the user's own code, safely

## Status

Accepted, 2026-12-20. Implemented in `inspect/src/host/data/` (`fn-*`, `action-host.ts`).

## Context

Data views read and change the user's own services (a database, Supabase, Airtable, an internal API). Feega ships no adapters for them. The user's coding agent writes a functions file, `.feega/views/<id>.functions.ts`, with named async functions that take and return JSON. Feega runs them and wires them to a view: `list` fills a table, `update(key, patch)`, `create(row)` and `remove(key)` back its edits, and custom names back buttons, forms and row actions.

This is code written by an agent, run on the user's machine, with the credentials of the project. The design below assumes the agent can be wrong or manipulated.

## Decision

1. **Nothing runs unapproved.** A functions file runs only after the user approves that exact version, per view, read functions included. The approval key is a hash of the file, of every local file it imports (the resolved graph inside the project) and of the list of functions declared as read. Any change revokes the approval, the permission to change data and every do-not-ask-again. A file that imports from outside the project, by absolute path or through a symlink, is refused.
2. **Only the owner approves.** Approve, turn on changes and do-not-ask-again exist only as editor messages from the owner's own window. A message that carries an author (a teammate over the relay, a Cloud session) is refused. The `feega_view` MCP tools write view specs only and have no way to approve, turn on or confirm; a test lists their names.
3. **Reads run free, changes ask every time.** Read functions are `list` and the names in `functions.read`; a spec cannot mark a call safe. Every other call shows the function, the file and the exact JSON input and needs a click from the person who asked, after the owner turned changes on. One call per confirmation, no bulk. A token runs once. The file hash is checked again when the call runs.
4. **Isolated process.** A child process with the project root as working directory, never the extension or the desktop process. Its environment is `PATH` plus what the project's own `.env` files declare, minus `FEEGA_*`, `RELAY_*` and variables that load code (`NODE_OPTIONS`, `NODE_PATH`, `LD_*`, `DYLD_*`). The runner reads input and writes output as JSON over stdio, console output is kept out of the result, a call ends after 15 seconds (its process group is killed) or 1 MB of output.
5. **Checked input and output.** The input must match the shape the spec declares for the function, if any. The output must be JSON; rows are lists of flat objects, control characters are removed, long values are cut and the webview draws every cell as text.
6. **Audit and limits.** `.feega/views/<id>.log.jsonl` is appended to, never rewritten, with time, actor, target, input hash, outcome and duration. Keys that look like credentials are masked and known secret values are scrubbed. At most 30 changes a minute per view, for functions and for the `composio`, `http` and `mcp` actions alike, which go through the same gate, confirmation and log.

## Threat model

### Prompt injection: an agent writes a malicious function

An attacker plants text in data the agent reads (an issue, a row, a web page) that makes it write a function that deletes data, exfiltrates secrets or runs a command.

- **Mitigated by:** the file does not run until the owner reads it in the editor and approves it, with its function names and a link that opens the source (1). A later edit, to the file or to anything it imports, asks again (1). The agent has no tool to approve (2). Changes show their exact input and need a click even after approval (3). The rate limit bounds a loop (6). The log shows what ran (6).
- **Residual risk:** approval is only as good as the owner's reading. A function that looks harmless can do harm in a way the reader misses, and an approved read function runs without asking, so a read that also writes will go unnoticed. Packages from `node_modules` are not part of the hash: a dependency changed by an install changes behaviour without asking again. The child process is not a sandbox: it has the user's file system and network access, with the project's credentials.

### Data exfiltration

A function sends credentials or data out, or a row carries a payload that makes Feega or the webview leak.

- **Mitigated by:** a minimal child environment: no Feega, relay, Supabase or account tokens, and nothing from the host environment but `PATH` (4). Only variables the project declares are passed. Output is capped, parsed as JSON and drawn as text, so a row cannot inject markup or script into the webview (5). Secret values are scrubbed from errors and the log (6).
- **Residual risk:** an approved function can send anything it can read to any host: the project's own credentials, its files, rows from its database. The environment limit protects Feega's secrets, not the project's. Approval is the control. `.env` is read by Feega on the owner's machine, so a malicious function can also read it directly from disk.

### A teammate escalates privileges

A member of a shared session or a Cloud workspace tries to approve a file, turn on changes, run someone else's confirmation or get a function that the owner never saw to run.

- **Mitigated by:** approve and turn on changes are owner-only: a message with an author is refused (2). A teammate can only trigger functions that are already approved, and each change still asks the person who clicked; a confirmation token belongs to the person who asked for it (3). The log carries the actor id (6). A file change after approval makes the next call fail until the owner approves again (1).
- **Residual risk:** a teammate who can write to the repository can change the file, but the change cannot run until the owner approves it. A teammate with write access to the owner's machine or to the Feega store of approvals is outside this model. When the owner has turned on changes and approved the file, every teammate can trigger its functions, each after their own confirmation, within the rate limit.

## Consequences

- A fresh file asks for a click before the table shows a row. That is the intended cost.
- Declaring a function as read is a statement in the spec that the approval hash covers, so a spec edit that adds one asks again.
- Windows is untested for the process group kill; it uses `taskkill /T /F`.
- Not in v1: sandboxing the child (no network, read-only file system), hashing `node_modules`, bulk changes, per-function permissions for teammates.
