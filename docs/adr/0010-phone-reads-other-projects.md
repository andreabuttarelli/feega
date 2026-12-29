# 0010 A paired phone reads the chats of other opened projects

## Status

Accepted, 2026-12-29.

## Decision

A host answers for one project. For the owner's paired phone only, it also lists and reads the
saved chats (`.feega/chats`) of the other projects this computer opened: desktop recents, or the
`--root` folders of `feega host`. The phone names them by ids the computer issued, never by path.
Guests, share links and teammates see the one project, as before.

Writing needs the desktop app. It alone opens a recent project behind the current tab, and hands
the connected project its loopback address and a random secret made for that launch, over stdin.
The other project gives that channel the standing of the paired phone, filtering both ways itself.
The message carries its own id, so a repeat is taken once. It is acknowledged only when the other
project has saved it in its chat; until then the phone keeps it, the computer retries, and the
owner can take it back. One relay host per computer stays.

## Consequences

A project opened this way runs as if clicked in recents, dev server included, until 10 idle
minutes pass. At most three stay open. Any recent project can be opened by the paired phone. No other project starts to be read. The list is read from disk on each request, with no file
watch, so it is as fresh as the last refresh and removal takes effect on the next request.
Without the desktop app, `npx feega` keeps no list and shows one project.
