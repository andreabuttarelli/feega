---
title: Settings
description: Every Feega setting and command.
sidebar:
  order: 1
---

Open **Settings** from the Feega logo menu, with the gear at the bottom of the sidebar, or with Cmd+, (Ctrl+, on Windows and Linux; in VS Code that shortcut opens the VS Code settings). Topics are on the left, and the search field finds a setting by name.

In VS Code, settings are under `feegaInspect.*`. With `npx feega`, they live in `.feega/settings.json` in the app folder.

| Setting | Default | Values | Meaning |
|---|---|---|---|
| `feegaInspect.styling` | `auto` | `auto`, `tailwind`, `css` | How style edits are written. Auto: Tailwind classes when the project has Tailwind, otherwise CSS in the component style block (Svelte, Vue), or an inline style in files without a stylesheet (JSX, HTML). |
| `feegaInspect.layout` | `chat` | `chat`, `classic` | Chat puts one chat with Feego and the live page side by side. Classic is the editor as it was before. With `npx feega`, `--layout=classic` does the same for one run. |
| `feegaInspect.autoInstall` | on | switch | Install dependencies when `node_modules` is missing, before the dev server starts. `FEEGA_NO_INSTALL=1` in the environment turns it off too. |
| `feegaInspect.devCommand` | empty | command | Command that starts the dev server. Empty: detected from `package.json`. |
| `feegaInspect.defaultSize` | `full` | `full`, `desktop`, `tablet`, `phone` | Device size the preview opens at. |
| `feegaInspect.keepServerAlive` | `10` | `0`, `10`, `30`, `60` | Minutes the dev server Feega started stays warm after the panel closes. `0` stops it on close. Closing the window always stops it. |
| `feegaInspect.editDestination` | `current-branch` | `current-branch`, `worktree` | Where your own edits go. Default for new projects; each project remembers its choice from the top bar. See [Where your edits go](/editing/feega-sessions/#where-your-edits-go). |
| `feega.agents.autoUpdate` | `true` | boolean | Fetch newer official Claude Code components in the background, once a day, so new models appear without a Feega update. Feega keeps the current and the previous copy, never touches your own install and sends nothing about you or your project. |
| `feega.agents.keepRunning` | `always` | `always`, `whileOpen` | Whether a running agent outlives the editor. `always`: it carries on after you close the window, reload the extension or quit the app. `whileOpen`: closing the editor stops it. See [Agents keep running](/more/ask-your-agent/#agents-keep-running). |
| `feega.agents.keepAwake` | `true` | boolean | Keep the computer awake while an agent is in a turn. See [Keeping the computer awake](/more/ask-your-agent/#keeping-the-computer-awake). |
| `feega.agents.stayReachable` | `false` | boolean | With a paired phone and the computer plugged in, keep the computer awake while Feega runs, so the phone always finds it. See [Keeping the computer awake](/more/ask-your-agent/#keeping-the-computer-awake). |
| `feegaInspect.chatDetail` | `conversation` | `conversation`, `steps`, `full` | How much of the agent's work the chat shows. See [Chat detail](/more/chat-with-your-agent/#chat-detail). |
| `feegaInspect.notifications` | `true` | boolean | Notify you when an AI agent needs you while Feega is out of view. See [Notifications](/more/chat-with-your-agent/#notifications). |
| `feegaInspect.notifyFinished` | `true` | boolean | Notify when an agent finishes. Needs `feegaInspect.notifications`. |
| `feegaInspect.notifyPermission` | `true` | boolean | Notify when an agent needs permission. Needs `feegaInspect.notifications`. |
| `feegaInspect.notifyPhone` | `true` | boolean | Push to the Feega mobile app when an agent needs an answer, finishes, or a proposal is ready. Names the agent and the chat title, never code or prompts. Only for a paired host (`npx feega host`) with the app signed in. Off when `DO_NOT_TRACK=1`. |
| `feegaInspect.routeGenerators` | `true` | boolean | Run route generators (`entries`, `getStaticPaths`) through the dev server to find example pages of dynamic routes in Pages. SvelteKit and Astro. This runs your project code. See [Pages](/editing/layers/#pages). |
| `feegaInspect.telemetry` | `true` | boolean | Anonymous usage counts. See [Privacy](/more/privacy/). |

## Commands

| Command | What it does |
|---|---|
| Feega: Open from current workspace | Starts the dev server and opens the app. |
| Feega: Design this folder with Feega | Same, from a folder in the Explorer. |
| Feega: Design this page with Feega | Same, from a `.svelte`, `.vue`, `.tsx`, `.jsx`, `.astro` or `.html` file. |
| Feega: Open from URL | Attach to an app already running at a URL. |
