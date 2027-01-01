<div align="center">
  <img src="docs/readme/logos/mark.svg" width="64" alt="Feega">

  <h1>Feega</h1>

  <p><b>The agent team built around your product.</b><br>Finally, an IDE for designers and product teams.</p>

  <p>
    <a href="https://www.feega.app/download"><img src="docs/readme/download-mac.svg" height="40" alt="Download for Mac"></a>
  </p>

  <p><sub>Also for <a href="https://www.feega.app/download">Windows and Linux</a>, <a href="https://marketplace.visualstudio.com/items?itemName=andreabuttarelli.feega">VS Code</a>, <a href="https://open-vsx.org/extension/AndreaButtarelli/feega">Cursor and Windsurf</a>, or <code>npx feega</code> · Apache 2.0</sub></p>
</div>

<img src="docs/readme/hero.webp" alt="Feega: two agent chats and agent cursors on the live page in the desktop app, and the list of agents in the phone app">

## What is it?

Feega is an open-source workspace where a team of agents works on your product with you.

Open your product and put agents to work on it. They design it, build it and look after it, each with a role, a memory and routines. They use the apps you connect and work on your real code. You watch your product change live, point at anything, and ask.

## Cut design time. Design directly in code.

You work on a canvas, like in Framer. Feega writes the code.

- **Start from what you have.** Open your running app, or bring in a file from Figma, Penpot or Pencil. An agent shows you its plan first, and turns the design into boards or real pages once you approve.
- **Paste from Figma.** Copy layers there, paste them into your page here. They arrive as code.
- **Edit by hand.** Text, layout, spacing, type and colours, at every screen size. No model, no credits, no waiting.
- **Your code, your way.** Your components, your classes, your tokens. Before you change a shared component, Feega tells you where it's used.

There is no second version to redraw, and nothing to hand off.

## Stay in control of your product

Agents build fast. Feega shows you what they built.

- **Flows.** Your pages, their states and the paths between them, on one map. Record the flows that matter, for people and for AI agents, and see which ones break.
- **Simulated visitors.** Agents play people with a goal, walk through your real pages, and tell you where they got stuck.
- **Every screen at once.** Phone, tablet and desktop side by side, live.
- **Review everything.** Every change is a diff you can read, keep or undo.

## Agents that notice first

A new commit, a page no flow covers, a design guide that's out of date: an agent spots it and asks you. Say yes, and it works on a separate version of the page and leaves you a proposal. Until you say yes, nothing runs and nothing changes.

## A team, not a chat

- **Roles and memory.** Each agent has its own job, remembers your project, and can message the others.
- **Goals and routines.** Set where the product should go, and the work that repeats: "every Monday at 9, check the home page".
- **Your apps.** Slack, Notion, Linear, PostHog, Google Analytics, GitHub and more.
- **Your agents.** Claude Code, Codex, OpenCode, Gemini CLI, Grok Build and others, with your own account. Or use Feega credits and install nothing.
- **From anywhere.** Follow and answer from your phone, or run projects in Feega Cloud.

Like Grok Bot, but open source, with the agents you choose, and built around your product.

## Collaborative, for the whole team

Share a link, and your team opens the same live product in the browser.

- **Edit together.** Everyone works on the same page at the same time. Changes land in one project, with one history.
- **A place for everyone.** Developers and designers edit, content editors change the text, and viewers look and comment. Guests can watch without an account.
- **Shared by the team.** Connect GitHub and your other apps once, for everyone.
- **One price, unlimited seats.** Working together is part of [Feega Cloud](https://www.feega.app/pricing). Working alone on your computer is free.

## Get started

```bash
npx feega
```

Run it in your project's folder. Feega starts your dev server and opens your app. Click something, or ask.

Prefer an app? [Download it](https://www.feega.app/download), or install the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=andreabuttarelli.feega).

Works with **React, Next.js, SvelteKit, Vue, Nuxt and Astro**.

**Use it from your agent:**

```bash
claude mcp add --transport http feega https://oh.feega.app/mcp
```

[Cursor, Codex, Windsurf, Zed and the rest](https://docs.feega.app/more/ai-agents/)

## Why Feega?

I'm Andrea, a designer and an engineer. I built [Teta](https://teta.so), a visual app builder used by nearly 500k people. It taught me one thing: tools that own your code lose to people who want to keep it.

Agents now write whole interfaces in minutes. Knowing what they built, and getting it right, is the hard part. Feega is made for that part, and your code stays yours.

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
- [@efekamak](https://github.com/efekamak): fixes for Windows and for editing ([#4604](https://github.com/andreabuttarelli/feega/pull/4604), [#4602](https://github.com/andreabuttarelli/feega/pull/4602), [#4600](https://github.com/andreabuttarelli/feega/pull/4600), [#4599](https://github.com/andreabuttarelli/feega/pull/4599), [#4596](https://github.com/andreabuttarelli/feega/pull/4596), [#4693](https://github.com/andreabuttarelli/feega/pull/4693), [#4694](https://github.com/andreabuttarelli/feega/pull/4694), [#4695](https://github.com/andreabuttarelli/feega/pull/4695), [#4696](https://github.com/andreabuttarelli/feega/pull/4696), [#4702](https://github.com/andreabuttarelli/feega/pull/4702), [#4703](https://github.com/andreabuttarelli/feega/pull/4703), [#4723](https://github.com/andreabuttarelli/feega/pull/4723), [#4724](https://github.com/andreabuttarelli/feega/pull/4724))

And to the people whose feedback shaped Feega:

- [@Mayhopar](https://github.com/Mayhopar), maker of [Starquix](https://github.com/Mayhopar/Starquix): a 40-minute video review in our first days, which we worked through point by point
- [@Teygeta](https://github.com/Teygeta): reported Node and pnpm not found with nvm and Homebrew ([#3269](https://github.com/andreabuttarelli/feega/pull/3269))
- [@lestolo](https://github.com/lestolo): hands-on feedback on monorepos, multi-repo workspaces, worktrees and agent setups, which led to workspaces and agent import
- [@cvqprs](https://github.com/cvqprs): reported the login toggle label, the AI slop checker stuck state and the template preview ([#3559](https://github.com/andreabuttarelli/feega/issues/3559), [#3558](https://github.com/andreabuttarelli/feega/issues/3558), [#3557](https://github.com/andreabuttarelli/feega/issues/3557))
- [@Sergiom16sb](https://github.com/Sergiom16sb): made projects that run on Vite+ selectable on the canvas ([#4950](https://github.com/andreabuttarelli/feega/pull/4950))
- [@venx-ecosystem](https://github.com/venx-ecosystem): reported agents missing on Windows and proposed the session handoff prompt ([#3429](https://github.com/andreabuttarelli/feega/issues/3429), [#3430](https://github.com/andreabuttarelli/feega/issues/3430))
- [@dev_exe_mv](https://x.com/dev_exe_mv): tested Feega in depth and privately reported a reflected XSS, an unchecked Host header and the start regressions of 0.8 ([#3987](https://github.com/andreabuttarelli/feega/pull/3987), [#3990](https://github.com/andreabuttarelli/feega/pull/3990), [#3988](https://github.com/andreabuttarelli/feega/pull/3988), [#3997](https://github.com/andreabuttarelli/feega/pull/3997)), then reviewed 0.13.1 and privately reported eight ways a project or a link could do more than you allowed, all fixed in 0.13.2 ([#4951](https://github.com/andreabuttarelli/feega/pull/4951))

## License

[Apache 2.0](LICENSE)
