# 0010 A paired phone reads the chats of other opened projects

## Status

Accepted, 2026-12-29. Writing to them is not built.

## Decision

A host answers for one project. For the owner's paired phone only, it also lists and reads the
saved chats (`.feega/chats`) of the other projects this computer opened: desktop recents, or the
`--root` folders of `feega host`. The phone names them by ids the computer issued, never by path.
Guests, share links and teammates see the one project, as before.

## Consequences

No other project starts to be read. The list is read from disk on each request, with no file
watch, so it is as fresh as the last refresh and removal takes effect on the next request.
Without the desktop app, `npx feega` keeps no list and shows one project.
