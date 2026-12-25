<div align="center">
  <img src="docs/readme/logos/mark.svg" width="64" alt="Feega">

  <h1>Feega</h1>

  <p><b>Design in your codebase.</b><br>Watch your app get better, every day.</p>

  <p>
    <a href="https://www.feega.app/download"><img src="docs/readme/download-mac.svg" height="40" alt="Download for Mac"></a>
  </p>

  <p><sub>Also for <a href="https://www.feega.app/download">Windows and Linux</a>, <a href="https://marketplace.visualstudio.com/items?itemName=andreabuttarelli.feega">VS Code</a>, <a href="https://open-vsx.org/extension/AndreaButtarelli/feega">Cursor and Windsurf</a>, or <code>npx feega</code> · Apache 2.0</sub></p>
</div>

<img src="docs/readme/hero.webp" alt="Feega: an agent chat on the left, the live app on desktop and phone on the right">

## What is it?

Feega is an open-source design workspace for product makers and their agents.

Your chat is on the left. Your running app is on the right, on every device. Ask for a change, or click anything and make it yourself. It is written to your source files, in your own components, classes and tokens.

No export, no handoff, no copy of your app. What you see is your app, and what you save is a diff.

This layout is new and still experimental. Start it with `npx feega --layout=chat`, or pick **Chat** under **Window layout** in Settings.

## Why Feega?

I'm Andrea, a designer and an engineer. I built [Teta](https://teta.so), a visual app builder used by nearly 500k people. It taught me one thing: tools that own your code lose to people who want to keep it.

Agents now write whole interfaces in minutes. Getting them right still means describing a margin in words. Feega is the opposite bet: your code stays yours, and you design on top of it.

## Features

- **Chat and app, side by side.** You talk to Feego, which works through Claude Code, Codex, OpenCode or another agent, with your own account. Point at an element and ask.
- **Every device at once.** Phone, tablet and desktop, live. Open a page on one and the others follow.
- **Tabs for the rest.** Pages, app flows, boards (beta), data and Markdown documents open next to your app.
- **Several projects at once.** Keep them open in the desktop app and switch from the side.
- **Edit visually.** Text, spacing, type, colours and layout, at every screen size. No model, no credits, no waiting.
- **Real code, real diffs.** Tailwind or plain CSS, written the way your project writes it. Review and undo every edit.
- **Know what you touch.** Before you change a shared component, Feega tells you where it's used. Edit it everywhere, or only here.
- **Edit with others.** Share a link, design together, and let content editors in for free.

Works with **React, Next.js, SvelteKit, Vue, Nuxt and Astro**.

## Light and fast

The next Mac app is built with Tauri instead of Electron. **It is not released yet.** The download above is still the Electron app.

| On an Apple silicon Mac | Electron app, 0.10.1 | New native app, unreleased |
|---|---|---|
| Size on disk | 299 MB | 103 MB |
| Download | 114 MB | 35 MB |
| Launch to editor ready | TODO(measure) | TODO(measure) |
| Memory at rest | TODO(measure) | TODO(measure) |
| Frames per second, pan | TODO(measure) | TODO(measure) |
| Frames per second, zoom | TODO(measure) | TODO(measure) |

The native app is not signed and has no updater yet, so its numbers can still move. Memory counts Feega and its web view processes, not your dev server or your agents.

## Get started

```bash
npx feega
```

Run it in your project's folder. Feega starts your dev server and opens your app. Click something.

Prefer an app? [Download it](https://www.feega.app/download), or install the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=andreabuttarelli.feega).

**Use it from your agent:**

```bash
claude mcp add --transport http feega https://oh.feega.app/mcp
```

[Cursor, Codex, Windsurf, Zed and the rest](https://docs.feega.app/more/ai-agents/)

## Good to know

- **It's free.** The editor is free for good. [Feega Cloud](https://www.feega.app/pricing) adds live sharing and editing together, for teams.
- **Your code stays with you.** Feega doesn't upload your files unless you share a live link or connect Feega Cloud. Your agent talks to its own provider, as it always does.
- **Usage data.** Never your code or your file names. [What is sent, and how to turn it off](https://docs.feega.app/integrations/telemetry/).
- **Windows is in beta.**

## Join in

[Docs](https://docs.feega.app) · [Report a bug](https://github.com/andreabuttarelli/feega/issues) · [Contribute](CONTRIBUTING.md)

If Feega saves you a trip to the code, a star helps others find it.

## Thanks

Thanks to everyone who has shipped a fix or a feature:

- [@Francesco215](https://github.com/Francesco215): `.deb` package so the desktop app starts on Ubuntu 24.04 ([#3183](https://github.com/andreabuttarelli/feega/pull/3183))
- [@ElGaleon](https://github.com/ElGaleon): the first Penpot import ([#4361](https://github.com/andreabuttarelli/feega/pull/4361))
- [@Jacky-Yeeo](https://github.com/Jacky-Yeeo): Orca plugin on Windows and in Simplified Chinese ([#3238](https://github.com/andreabuttarelli/feega/pull/3238), [#3239](https://github.com/andreabuttarelli/feega/pull/3239))
- [@efekamak](https://github.com/efekamak): fixes for Windows and for editing ([#4604](https://github.com/andreabuttarelli/feega/pull/4604), [#4602](https://github.com/andreabuttarelli/feega/pull/4602), [#4600](https://github.com/andreabuttarelli/feega/pull/4600), [#4599](https://github.com/andreabuttarelli/feega/pull/4599), [#4596](https://github.com/andreabuttarelli/feega/pull/4596))

And to the people whose feedback shaped Feega:

- [@Mayhopar](https://github.com/Mayhopar), maker of [Starquix](https://github.com/Mayhopar/Starquix): a 40-minute video review in our first days, which we worked through point by point
- [@Teygeta](https://github.com/Teygeta): reported Node and pnpm not found with nvm and Homebrew ([#3269](https://github.com/andreabuttarelli/feega/pull/3269))
- [@lestolo](https://github.com/lestolo): hands-on feedback on monorepos, multi-repo workspaces, worktrees and agent setups, which led to workspaces and agent import
- [@cvqprs](https://github.com/cvqprs): reported the login toggle label, the AI slop checker stuck state and the template preview ([#3559](https://github.com/andreabuttarelli/feega/issues/3559), [#3558](https://github.com/andreabuttarelli/feega/issues/3558), [#3557](https://github.com/andreabuttarelli/feega/issues/3557))
- [@venx-ecosystem](https://github.com/venx-ecosystem): reported agents missing on Windows and proposed the session handoff prompt ([#3429](https://github.com/andreabuttarelli/feega/issues/3429), [#3430](https://github.com/andreabuttarelli/feega/issues/3430))
- [@dev_exe_mv](https://x.com/dev_exe_mv): tested Feega in depth and privately reported a reflected XSS, an unchecked Host header and the start regressions of 0.8 ([#3987](https://github.com/andreabuttarelli/feega/pull/3987), [#3990](https://github.com/andreabuttarelli/feega/pull/3990), [#3988](https://github.com/andreabuttarelli/feega/pull/3988), [#3997](https://github.com/andreabuttarelli/feega/pull/3997))

## License

[Apache 2.0](LICENSE)
