---
title: Privacy
description: What stays on your machine and what is sent.
sidebar:
  order: 4
---

- Your code never leaves your machine. There is no cloud copy and no model.
- No account is needed.
- An email you leave for [updates](/more/updates/) is the only thing it is used for.
- If you sign in, your sign-in goes to Feega, and so do the name, framework, GitHub repository, branch and computer name of the projects you open, never the folder path. See [projects across devices](/more/account/).
- Anonymous usage counts (opens, edits, framework and version, package manager, project size ranges, whether the Git remote is on GitHub, GitLab or Bitbucket, the name of a public GitHub repository, a hashed device ID, Node, CPU and memory ranges, styling system, the kind of agent failure, and whether a run is in CI, a terminal or a container and which tool started it) are sent, with no code and no paths. See [what is sent](/integrations/telemetry/). Turn them off with [`feegaInspect.telemetry`](/more/settings/). They are also off when VS Code telemetry is off.
- If you add Feega to Claude as a [connector](/more/use-feega-from-claude/), Feega keeps hashed sign-in tokens only. File contents, edits and screenshots pass through to answer Claude and are not stored.
