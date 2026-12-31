# 0011 One chat, any project

## Status

Accepted as a direction, 2026-12-31. Built in steps, off until all of them work together.

## Decision

A person writes first and picks nothing. Feego answers, joins a project the person has, or makes a
new app or design. The chat stays one chat: same page, same messages, one row in the list.

A chat has its own id, a trail. A trail is an ordered list of legs, each leg being one chat saved in
one project, as today. The last leg is the live one. Reading a trail joins its legs, writing goes to
the last. Moving to another project adds a leg. Nothing is copied into Feega's servers.

A new project is made where the chat already runs, so it needs no move. Joining an existing project
adds a leg only after that project has saved the first message there. Until then the chat stays on
the old leg, and a failed move changes nothing.

A new project may have no GitHub repository. Feega Cloud keeps its files, with a copy outside the
machine, until the person saves them to GitHub. Such a project is never deleted for being idle.

Moving into a shared project shows the team a summary of the work asked, not the earlier messages.

## Steps

1. Trails on the phone, proven with two projects and no visible change.
2. Projects without a repository, with a copy outside the machine.
3. The choice made by Feego, asking only when two projects fit.
4. The same trail on desktop, tablet and web. On the desktop home the left section keeps the recent folders and projects and gains the prompt input: writing starts a chat at once, picking a project still opens it. The project is chosen or created later, or never.
