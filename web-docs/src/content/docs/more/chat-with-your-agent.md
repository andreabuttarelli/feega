---
title: Chat with your coding agent
description: Talk to Claude Code, Codex, OpenCode, Gemini CLI, Grok Build and other ACP agents from the agent panel, with the selected element attached.
sidebar:
  order: 7
---

**Agents** mode, the sparkle icon in the rail at the far left, is a chat with the coding agent already installed on your machine. Feega uses your own subscription and login: it adds no model, key or billing.

It works in the VS Code extension and in `npx feega`.

The agent works where the project is. On your computer, your own Claude Code, Codex or OpenCode answers; in Feega Cloud, only Feega AI answers, paid with your workspace's credits.

## Run a chat on another computer

In the Feega app on your Mac, an empty chat shows where it will run, under the field. The menu has one section for each other computer on your account, with **No project** and its projects. A computer that is off stays listed, with **off** and when it was last seen.

Pick a row there and write. With the first message the chat starts on that computer, with its own Claude Code, Codex or OpenCode, and that computer opens in a window here. Nothing starts until you send, and your text stays in the field if it does not arrive.

- On that computer, open a project and click the phone icon once, so this one may open it.
- Selected elements and attached files stay on this computer. Pictures go with the message.
- To open a folder on that computer, open it there first.

## Agents ask first

Anything an agent starts without you typing it is a proposal, never work. That covers the problems found when the project opens, [the first setup](/getting-started/first-opening/), [wakeups](/editing/proactive-agents/) and [routines](/editing/routines/) that fire on a schedule, a signal, a webhook or a GitHub event.

Feega only looks, with what it already has: the page checks, the cached facts, no model run. Then the agent leaves one short message in its own chat, and on Telegram if you linked it:

> Found 3 things on /pricing: CTA contrast low, mobile header overflows, two different blues. Fix them? About 40k tokens.

In a new project the first of these messages waits until you have written to an agent. The same problem found more than once is said once, with the count.

It is a normal chat message, with no card or permission prompt. Answer in plain words: `yes`, `sì`, `go`, `only the first`, `no`, `later`. A clear yes, no or later is read by Feega and costs nothing; anything else goes to the agent as a normal turn, with its own proposal attached, so it does what you named. After a yes the work stays within the stated budget and the agent warns you before it would go past it. After a no, or no answer, nothing runs.

The estimate comes from your own history: the token counts of the agent's past routine runs and the usage of its chats. With no history it starts from a conservative number, and it says when the estimate is a large share of what is left of your daily token limit in `.feega/governance.json`.

The same findings are not asked again. Feega waits 7 days after asking, a day after a later and 30 days after a no, and keeps one open question per agent. Things you type yourself run directly, as always.

## See what works in the background

A line above the message box, such as **2 subagents working**, appears while a chat has work in the background. Each chat counts only its own: the subagents and commands its agent runs, its run in a worktree, and the agents it delegated to. It is hidden when there is none.

The agent rail, where it is shown, has a green dot with the count of the whole project. That one also includes running routines and team agents working in a chat you are not looking at.

Every agent gets command rows from the standard tool calls: a command still running in a turn appears after 15 seconds, and a command that keeps running after its tool call returns (on macOS and Linux) stays listed while its process is alive. Background subagents stay listed after the turn ends until the agent reports they ended. Agents that send their own task updates give the task's own title and exact end. Claude Code's async task stream is not enabled because it changes how the chat draws tool calls, so its background commands are found by their process.

Click it for the list, which scrolls when it is longer than the window. Each row shows the task, its kind, the chat it belongs to, how long it has run and the latest step. Click a row to open its chat, or the routines for a routine. **Stop** appears for worktree runs, delegated agents and team agents; commands, subagents and routines cannot be stopped one by one.

## Keep working while a subagent runs

A Claude Code subagent (its Task or Agent call) runs inside the agent's turn, so the agent is busy until the subagent finishes. To keep the agent free, ask it to hand long or independent work to a delegated agent. Feega gives agents the `feega_delegate` tool and tells them to prefer it for long work, never for a small edit.

The agent can also manage the helpers it started, by id: stop one, continue it with a new task in the same chat, or read its whole result in pages (replies in the chat are cut). It cannot touch another chat's helpers, and a helper never has more permissions than the chat that started it. If Feega restarts while a helper is working, the helper is marked as interrupted and is not run again. Stopping a chat stops its helpers and says how many.

Start a message with `@provider` (or `@provider:model`) to have the agent hand that message's work to a helper on that provider. Typing `@` lists the providers helpers may use. It applies to that message only.

A helper can run on a different provider, model and reasoning level than the chat. Say what you want ("one with Claude, one with Codex") and the agent picks them. Otherwise it takes the cheapest model that does the job well, from any provider you allow, and keeps a strong one for planning and hard problems. The agent first lists what is installed and signed in on your computer, with the real model names. A wrong choice is refused with the valid ones, never switched silently. If the provider hits its limit, the helper stops and says so.

Feega keeps one record per chat turn on your computer: provider, model, effort, chat or helper, context used, duration, and whether it failed or you stopped, undid, retried or changed the model. No message, file name or code is in it, and Feega does not upload it. Only the newest 500 are kept. When an agent lists providers for a helper, it sees the counts per model.

Providers billed by use (Feega credits, API keys, OpenCode) are off for helpers until you turn them on: open the agent's settings and use the **Helpers may use** rows. Subscriptions are on. A chat already running on one of those providers may still start helpers on itself. The chat list shows each helper's provider logo, model and reasoning.

A delegated agent is another chat of the same agent, started in the background in its own worktree. The call returns at once, so the main agent answers you, or ends its turn, while the delegated one works. It shows in the background count as a delegated agent, and its chat is in the list.

When it finishes, its summary arrives in the chat that started it as a message with an **Open run** chip. If that agent is idle, the message becomes a new turn and it carries on with the result. If it is busy, the message waits for the end of its turn. The delegated agent's changes stay in its worktree for you to review, as for any worktree run. A delegated agent cannot delegate again, and at most three run at once.

**Stop** on a delegated agent ends its processes within seconds. Its chat stays and starts the agent again, with the conversation, when you write to it. If it had changed files, its worktree stays for review. If it had changed nothing, the worktree is removed, and a later message to that chat runs in your project folder. A finished agent that sits idle ends its processes after ten minutes and starts again the same way.

## Supported agents

Feega talks to agents over the [Agent Client Protocol](https://agentclientprotocol.com). The agent picker shows each provider's logo and lists the ones it finds on your machine; the others appear dimmed under **Not installed** inside the picker, with the command to install them. Providers and models also load on the Home screen before you open a project. Feega checks each installed agent once per computer in the background and keeps the answer for every project. A ready agent is not checked again when you pick it. A signed-out or failed agent is not started again on later openings; a signed-out agent gets one more start when you come back to Feega after signing in to it in a terminal, while picking a signed-out or failed one, pressing **check again**, a CLI version change, or signing in to Feega for the Feega agent checks it again. The next real chat with it refreshes its models. Antigravity and Grok Build start only when you pick them, because starting them opens their sign-in page in the browser; every other agent starts in the background without opening a browser page.

The **model** menu includes search by model name or id, cached instant loading, and progressive pagination (30 models at a time with **show more** and scroll-to-load for long lists such as OpenCode). The **reasoning** menu stays visible even while models load; agents that do not expose a model list settle to **default** (`managed by <agent>`).

Under the prompt a quiet row shows the provider, model and reasoning the chat uses; click one to open its menu on that page. It updates as soon as you pick another value.

| Agent | Started as |
| --- | --- |
| Claude Code | `@agentclientprotocol/claude-agent-acp` (adapter) |
| Codex | `@agentclientprotocol/codex-acp` (adapter) |
| Pi | `pi-acp` (adapter) |
| OpenCode | `opencode acp` |
| Gemini CLI | `gemini --acp` |
| Grok Build | `grok agent stdio` |
| Cursor Agent | `cursor-agent acp` |
| GitHub Copilot | `copilot --acp` |
| Goose | `goose acp` |
| Qwen Code | `qwen --acp` |
| Kiro | `kiro-cli acp` |
| Devin | `devin acp` |
| Augment | `auggie --acp` |
| Cline | `cline --acp` |
| Kimi CLI | `kimi acp` |
| Qoder | `qodercli --acp` |
| Factory Droid | `droid exec --output-format acp` |
| Mistral Vibe | `vibe-acp` |
| Antigravity | `agy acp` |

Claude Code, Codex and Pi need a small open-source adapter. Feega downloads it once from npm, at an exact pinned version, with your own `npm install` into its own storage folder (the extension's storage in VS Code, the `feega` cache folder for `npx feega`). Nothing is installed globally and no `npx` runs later: the adapter starts directly with Node.

The download happens in the background when Feega starts, for each of these agents found on your computer, so the first message does not wait for it. The **connect Feega to your agents** onboarding step shows its progress. If you write before it ends, the chat shows that the agent is starting. It needs Node.js with `npm` and a network connection once. If either is missing, the chat shows the reason with a **Retry** button. When Feega updates an adapter version, the old one is deleted.

### Which Claude Code and Codex it runs

For Claude Code and Codex, Feega runs **your own installed command line tool**, found on your `PATH`, whenever it is at least as new as the copy Feega would install (Claude Code 2.1.354, Codex 0.177.4) and a short start-up check passes: Feega starts the agent, initializes it and reads its model list, without sending a prompt. Your login, settings, MCP servers, skills and saved sessions are the ones your terminal uses, and the models offered are the ones your tool offers, so updating the tool updates the models.

Only when you have none, or yours is too old or fails the check, Feega installs its own copy of the tool next to the adapter, in the same storage folder. That copy is a few hundred megabytes. When your own tool is used, Feega skips that download. Feega never changes your install and never runs an update for you.

## Talk to the website

Select an element in the preview, then write. The element is attached to your message as a chip with its file, line and selector, and how widely it is shared. Remove the chip with the **×** to send the message without it.

## Let the agent see the page

When the agent accepts images, a **camera** button appears next to Send. It attaches a screenshot of the tab you are looking at: the page, or the component in the focus tab. Screenshots count toward the image limit below.

Feega also starts a small local server beside the agent, with two tools the agent can call on its own:

- `feega_screenshot` returns a screenshot of the current tab. Pass `selection` to crop it to the selected element.
- `feega_context` returns the same block the message box attaches: the selected elements with file, line and selector, plus the page, preview width, breakpoint, theme, state and focused component.

The screenshot is drawn inside your page and goes from the editor to the agent on your machine; Feega does not upload it. Agents that do not accept images get no camera button. The same tools are available to any agent through [`npx feega mcp`](/more/connect-your-agent-via-mcp/).

## Attach images

When the agent accepts images, **+ > Add image** picks PNG, JPG, WebP or GIF files. You can also paste an image with Cmd/Ctrl+V or drop image files on the message box. Attached images show as thumbnails above the text; remove one with its **×**. A message carries up to 5 images of up to 5 MB each, screenshots included, and Feega says so when you go over.

Images go straight from the editor to your own agent, the same way as screenshots. Feega does not upload them. They appear as thumbnails in the message you sent, and stay there when you reopen the chat; click one to open it in the image viewer. Feega keeps the files next to your saved chats, outside your project, once per image, and deletes them with the chat. The stored images are capped at 200 MB per project, oldest first. For an agent that cannot read images, **Add image** is disabled and a paste or drop is refused with "This agent can't read images".


## Pasted text

Paste a long text, about 10 lines or 800 characters, and it becomes an attachment above the message box instead of filling it. The chip shows the first line, the line count and whether it looks like text or code. Click it to read and edit; **Put in message** moves it back into the box, **Download** saves it as a text file, **×** removes it, and **Undo** brings it back. A message takes up to 8 pasted texts of up to 100,000 characters each, and Feega says so when you go over. Hold Shift while pasting to put the text in the box as before. Pasted texts stay with the unsent message when you reopen the chat. The agent receives the full text between clear markers, and the sent message shows each one as an attachment you can click to read.

## Pull requests, branches and commits

In the chat, `#123`, branch names, worktrees and commit hashes become chips when they exist in the project's repository. `#1` in plain prose, `#333333`, headings and code blocks stay text.

Click a chip for a card with the title, state, author and changed files. **Open on GitHub** opens the page. **See in Feega** shows that version next to the current one in compare. A pull request from someone else's fork asks for confirmation first, because showing it runs their code.

Branches, worktrees and commits come from local git. Pull request and issue numbers need the `gh` command signed in, and stay plain text without it.

## Code blocks

Fenced code in the chat, from the agent and from you, shows its language next to the **Copy** button. HTML, Svelte, CSS, JavaScript, TypeScript, JSON and shell are coloured. Blocks longer than 12 lines fold, and **Show all** opens them. Copy always takes the whole block. A block still streaming stays plain until its fence closes.

## What the agent can do

- Replies stream in as the agent writes them, with its plan and tool calls.
- Before a tool that changes something, the agent asks: **Allow** or **Reject**. A file write shows its diff first.
- The picker at the bottom left of the message box sets how much it may do without asking. It lists the modes the agent itself offers (for Claude Code: Default, Accept edits, Plan and so on), and Feega's own choice: **Ask every time**, **Allow edits, ask for commands** or **Auto**. Each project remembers its choice, and the `feegaInspect.aiPermissions` setting sets the default, **Auto** unless you change it. A choice you made is kept. Feega's own tools (pointing, screenshots, reading the selection) never ask, and read-only commands such as `git status` count as reads. An answered permission leaves the chat. Feega starts the agent in its mode that asks, so these rules always apply. If the agent was set to its own auto mode, Feega switches it back and picks **Auto** for the project: no prompts in normal work, and hard blocks, your rules and untrusted content still apply. Pick the agent's own auto or bypass mode in the picker to turn the rules off. A project that saved **Allow all** now shows **Auto**.
- Next to it, the **Model** and **Effort** pickers show the choices the agent advertises, with its own names (for Codex, "Reasoning effort"). Agents that list their models separately, such as Gemini CLI, still get the **Model** picker; their effort picker appears only if they offer one. They are hidden when the agent offers none. Each chat remembers its choice and restores it when you reopen the chat; a new chat starts with what you last picked for that agent.
- Click an agent in the rail and its chat opens docked beside the rail; the canvas makes room. Click another agent and its chat takes the dock, and the first one goes back to its face in the rail, still working. Drag the dock's right edge to resize it; Feega remembers the width.
- Drag the chat's header away from the edge to detach it as a floating window, and drag it back to the left or right edge to dock it again. A floating window opens clear of the Properties bar, and smaller when the editor is small. You can drag or resize it anywhere in the editor, over the Properties bar too; it docks only when the pointer reaches the edge of the editor.
- When a docked chat would leave the canvas too narrow, Feega closes Layers and opens it again once the chat is gone. Below 900 px of editor width the chat opens over the canvas instead.
- In the rail, a face with a bar under it is a chat you minimised, a moving dot marks working, and a dot marks an agent that needs your answer, whether or not its chat is on screen. Closing or minimising a chat never stops the agent. Feega keeps at most six chats live and lets go of the oldest minimised ones; they reopen from the rail.
- **Full screen** (or double-click the header) lists every chat of the project on the left, the ones waiting for you first, and opens the chat next to the page preview. Click a chat to open it. The preview shows the worktree of the open chat, and closing it is remembered. The menu next to the agent's name holds **Agent settings** and **Memory**.

- **Pin to side** docks the chat as a column next to the rail; drag its edge to resize it. Click another agent while pinned to open a second column, up to three. Clicking an agent that is already open focuses its column. Columns share the window with the page preview, so on a narrow window they get narrower and then the oldest one closes. Closing a column ends its session.
- Drag the right edge of the chat to resize it, pinned or floating. Feega remembers each width.
- When the agent lists a newer model of the family a chat is on, a quiet line next to the pickers says so, for example "Opus 5.6 is available · Switch"; **×** hides it for that model. **Switch** changes every open chat of that agent that is on the older model. An idle chat changes at once. A chat in the middle of a reply shows "Switching when this reply ends" and changes between turns, never while a subagent runs and never by cancelling anything. Messages you send meanwhile keep their order and go to the new model, and the thread then says "Now on Opus 5.6". Draft, mode, permissions and effort stay as they were (an effort the new model lacks becomes the nearest one). If the change fails, the chat stays on its model, the messages are delivered there, and the line gives the reason with **Retry**. Feega never changes a model you picked on its own.
- The footer under the message box shows where the agent works, "main checkout" or "worktree 1e91", with the branch. Click a worktree to open it. On the right are the model and, when the agent reports it, a ring with the share of its context window used. Click the ring for the Context panel.
- **Stop** cancels the current turn. Messages you queued stay queued and go out once it has stopped.
- The message box stays open while the agent works. A message sent mid-turn reaches the agent at its next step, not at the end of the turn. An agent that takes input mid-turn, such as Claude Code and Codex, gets it into the running turn at once. For any other agent, Feega cancels the turn at its next message or tool call, then resumes it with your messages, in order, as one prompt. It never cancels in the middle of a file write or while a subagent runs. Until then the message shows as a dashed **Next** bubble under the thread; pencil edits it and **×** removes it. Once delivered it sits in the thread where the agent received it. An agent that cannot be cancelled gets the same **Next** bubble and the messages go out when the turn ends.
- Files the agent writes land in the **Changes** tab as one change each, marked with the agent's name. [Undo them](/editing/undo-and-changes/) like any other change.

Agent replies render Markdown: tables, headings, lists, links, quotes, inline code and code blocks with a copy button. Raw HTML is shown as text, never run.

## Chat detail

By default the chat shows the conversation: your messages, the agent's replies, messages between agents, permission prompts and errors. While the agent works, one line under the last message says what it is doing, such as "editing +page.svelte", "running npm run build", "searching for Header" or the step of its plan under way, and files it changed appear as one "Changed 2 files" chip that opens the diff. Messages from other agents collapse to one line; click it to read them.

In the chat layout, the changes of a turn are one line, **1 file changed**: click it for the files and their diffs, with **undo** on the same line. **Undo** takes back just the files that turn changed; if one changed since, nothing is touched and Feega names it. It is not shown when the turn cannot be taken back, for example when two chats were working at once. Files you edit in another editor while a turn is running count as the turn's, and go back too.

Change it with **Chat detail** in the agent settings (the gear in the chat header) or with `feegaInspect.chatDetail`: **Conversation**, **Steps** (adds one collapsed row per tool call, without output) or **Full** (everything the agent does, with its output).

## File links

A file the agent mentions shows as a blue file chip: a link to a file, a path in backticks, or a path in plain text such as `src/lib/Button.svelte:42`, in a paragraph, a list or a table. The chip shows the path and the line range. Click it to open the file in your editor at that line. Feega draws a chip only for a file that exists. A project file opens in the editor. An absolute path outside the project, such as a screenshot in `/tmp`, shows as a chip too, and clicking it reveals the file in Finder. Paths with `..`, or through a symlink that leaves the project, stay plain text and never open.

## Images, video and pages in the chat

When the agent names an image, a video, an HTML page or a Markdown file by its path, Feega shows it in the chat under the message, and also lists the path as a chip.

| File | In the chat | Click |
| --- | --- | --- |
| Image (`png`, `jpg`, `webp`, `gif`, `svg`) | One image uses the width of the chat, up to a height limit, never larger than it is. Several form a grid. | Full-window viewer with previous and next, **Reveal in Finder**, **Open**, **Download**, and `Esc` to close |
| Video (`mp4`, `webm`, `mov`) | Player | Plays in place |
| HTML (`html`) | Preview card, scaled to fit | Opens at full size |
| Markdown (`md`) | Card with the title and the first lines | Opens in a reader |
| Anything else | File chip | Opens in the editor, or reveals in Finder |

Images a tool returns, such as a screenshot tool, show the same way.

The image viewer opens over the whole window, with the picture centred and kept at its own size, never cropped or enlarged past it. Click the dark backdrop, the close button or press `Esc` to close it; the arrow keys step through the images. Your own images open in the same viewer.

Every attachment has a **Download** button: in the viewer, and a small one on each card and thumbnail when you point at it or focus it (always visible on touch). It works for images from the agent, images you sent, tool images, video, HTML, Markdown, pasted text and attached files that can be read. The file is saved to the folder you choose, or Downloads in `npx feega`; if saving fails, the chat says so.

In the chat layout, a Markdown file is a document card with its title, file name and a formatted preview, and the whole card opens it. File chips are neutral. **Add to board** is an icon that appears when you point at or focus a card, and only on images and notes.

Feega serves only the files the agent referenced in its messages, and only if the file exists, is under its size limit (images 8 MB, video 24 MB, HTML and Markdown 2 MB) and its content matches its extension. HTML previews run in a sandbox with scripts, forms and same-origin access turned off, so a page cannot reach Feega or your project. Feega also tells each agent to write the absolute path of what it creates, and to save it in the project (`.feega/` or another project folder) instead of `/tmp`.

Each card has an **Add to board** button. For an image or a Markdown note it lists your boards and **New board**, and adds the file there as an image or a doc. Other kinds keep the button disabled.

## Notifications

When an agent finishes a turn or asks for permission and you are not looking at Feega, Feega tells you. The title says who and what happened, with the name the agent has in its chat: "Ada finished", "Ada needs permission to run a command". Below it are the chat title and the project, never code. Stopping a turn yourself sends nothing.

The Mac app and `npx feega` also show the agent's face. On macOS it sits beside the text, next to the Feega icon. VS Code messages, the Windows and Linux desktop apps and proposals from proactive agents show text only.

You are not looking when the panel is hidden or the window is in the background. In the desktop app, another tab being active counts too.

- **VS Code:** a message with an **Open** button. Permission requests show as a warning. **Open** brings the panel forward and opens the chat.
- **`npx feega`:** a browser notification. The browser asks for permission the first time. Clicking it focuses the tab and opens the chat.
- **Desktop app:** a system notification. The dock icon shows a badge while a permission request waits, and clears it when you answer. Clicking the notification focuses the window, switches to the tab and opens the chat.

Turn them off in the Feega menu under Settings, or with [`feegaInspect.notifications`](/more/settings/). `feegaInspect.notifyFinished` and `feegaInspect.notifyPermission` switch each kind off on its own.

## Import a conversation

Click **+** in the message box, then **Import conversation…**. The list shows recent sessions for the open project only:

- **Claude Code**, from `~/.claude/projects/`.
- **Codex**, from `~/.codex/sessions/`, matched by the folder recorded in the session.

Each row has the agent, the title or first message, the date and the message count. Feega reads these files only when the list opens, never changes them and uploads nothing.

Click a row to continue it:

- **Resume.** If the agent can fork the session (Claude Code and Codex both can), Feega continues in a copy of it. The agent keeps its full context, the past messages appear in the thread, and new messages go only to the copy. The original session is never written. If the fork fails, the chat falls back to the summary.
- **Summary.** If you pick another agent under **Continue with**, the agent is not installed, or it cannot fork the session, Feega starts a new chat. The first message carries a condensed summary: what you asked, the files changed, the errors and the decisions, with the latest messages in full. The original conversation sits collapsed at the top of the thread.

**Paste conversation** takes text copied from claude.ai or ChatGPT. **Import file** takes an exported `.json` or `.md` transcript. Both always use the summary.

## Chats

Every chat is saved on your machine, per project, with its agent, mode and messages. Close Feega and reopen it: the chats are still there.

The clock icon at the top right of the chat opens the list. Each row shows the agent, the first prompt as the title, how long ago it was active, and a green dot while the agent is working. **New chat** starts another one; hover a row to rename or delete it. Deleting asks first.

On the desktop app, a new, empty chat shows a chip above the prompt with the project in view and the name of the computer, or **No project**. Use it to choose another recent project, open a folder, or start without a project. What you have written and attached moves with you, unsent. The chip goes away after the first message.

Chats run in parallel. Switching to another chat does not stop the one that is working. At most four agents run at once; an idle one is parked to make room, and if all four are busy Feega says so.

When you write in an old chat, Feega asks the agent to load its earlier session, if it supports that, so it keeps the context. If not, the history stays visible, a note says "New session — the agent doesn't remember earlier messages", and the agent starts fresh.

Feega signs in to agents that ask for it with the login method they offer (for example Cursor Agent after `agent login`).

The agent runs in your project folder. It can only read and write files inside it. To keep its work out of your files until you approve it, use [Ask your agent](/more/ask-your-agent/).

## Skills

Every agent can use the skills you already have: the ones in your home folder and the ones in the project, whatever the agent.

- Claude Code loads `~/.claude/skills` and the project `.claude/skills` itself, including inside an agent's worktree. Skills that git does not track, or that `.gitignore` hides, are linked into the worktree so they are there, and they never end up in the agent's changes.
- Codex loads `~/.codex/skills`, `~/.agents/skills` and the project `.codex/skills` and `.agents/skills`.
- A skill that sits in another provider's folder, and every skill for an agent without native skills, is listed in the agent's first message with its name, description and path. The agent reads the one it needs with the `feega_skill_read` tool.

When an agent finds a capability no skill covers, it can draft one in `.feega/skills-proposed/<name>/SKILL.md`. Feega shows **Agent proposes a skill** above the chat. **Accept** moves it to `.claude/skills`; **Dismiss** deletes the draft. Feega never installs a skill without your click and never downloads one.

## Tool servers (MCP)

Every agent gets Feega's own tools plus the MCP servers you already set up.

- Claude Code reads its own configs: `~/.claude.json`, the project `.mcp.json` with the approvals you gave, and your claude.ai connectors. Feega adds nothing and overrides nothing. In an agent's worktree, a `.mcp.json` that git does not track is linked in, so it still applies.
- Other agents get the servers translated for them, stdio, http and sse, with env and headers: project `.mcp.json`, `.cursor/mcp.json` and `.vscode/mcp.json`, and your user configs from Claude Desktop, Cursor, Windsurf, Gemini CLI, Zed, VS Code and Codex. Codex keeps reading its own `~/.codex/config.toml`.
- A server in a project file is passed only if you approved it in Claude Code, or approved all project servers, and did not disable it. A server you disabled for the project is dropped.
- A server found twice, by name or by command, is passed once. Env values and headers go to the agent as they are and are never logged or shown.

## What an agent has loaded

Open an agent's settings (the gear in its header) to see **Skills** and **MCP servers** for the provider it runs on. Each skill shows where it lives and whether the agent loads it itself or Feega lists it in the first message. Each server shows its config file and whether Feega adds it, the agent reads it itself, it needs your approval in Claude Code, or you disabled it. The list is read only and never shows env values or headers.

## Don't suggest this again

Tell any agent in chat, in any language, never to suggest something again, or choose **Don't suggest this again** next to **No** on a decision card on desktop or phone. Feega saves it for the project in `.feega/never-again.json` and passes the list to every agent turn and wakeup as standing instructions. Open **Agent settings** to see the list and remove an entry at any time.

## Dictation

On macOS, Windows and Linux, a mic button takes the place of send while the message box is empty, and sits beside it once you type. Click it, speak, click again or press Esc to stop. The words appear in the input as you speak, and a final pass when you stop corrects them. Edit them before sending.

The language is detected from your voice across 75 languages, so you can speak in any of them without choosing anything. There is no language setting.

On Apple Silicon Macs (macOS 15 or newer), Linux x64 (with AVX2) and Windows x64, Feega uses [blood-stt](https://github.com/forktheseguys/blood-stt) with TinyASR language packs, Silero VAD and TinyLID. It starts with the language you spoke last, then your system language, then English. If you speak another language whose pack is installed, Feega switches to it automatically. If that pack is not installed yet, Feega offers to download it and hands that take to Apple speech (in the detected language), your cloud provider if configured, or local Whisper.

Some voices, and very short sentences, leave the language uncertain. When that happens in a take of 4 seconds or more, Feega offers one more local model (Whisper base, about 60 MB). Once it is installed, Feega uses it to check which language fits, and writes what it heard when none does. It also writes takes in a language whose pack is not installed yet. You never have to install it: the first download stays at about 39 MB, and each other language pack (about 30 to 40 MB) is downloaded only if you accept it.

Nothing is downloaded until you click Talk or the mic button. A card beside that button lists each file, where it comes from and how big it is. Click Download to install the engine, detectors and the pack for your system language (about 39 MB in all, checked by size and SHA-256) into `~/.feega/blood-stt/`. On Windows and Linux, setup also installs the microphone package (`node-web-audio-api`). Click Cancel on a Mac where Apple speech works and Feega uses Apple speech for the rest of the session with no download.

On Intel Macs, macOS 14 and older, Linux ARM and Windows ARM, there is no blood-stt build, so Feega keeps the existing engines: Apple speech recognition on a Mac (with its small helper shipped inside the desktop app and VS Code extension, or compiled on first use with `npx feega`), and local Whisper otherwise. When Whisper setup runs, the button shows "Setting up" with a percentage while Feega:

1. installs [whisper.cpp](https://github.com/ggml-org/whisper.cpp) as a prebuilt npm package into `~/.feega/whisper/npm` (with the microphone package on Windows and Linux). It needs Node's `npm`, no Homebrew and no admin rights. If that fails, Feega uses a `whisper-cli` already on your PATH, or installs `whisper-cpp` with Homebrew. Without Homebrew it shows the command to run.
2. downloads the multilingual `ggml-small.bin` model (about 470 MB) into `~/.feega/whisper/` and checks its size and hash. A larger model already in that folder, or the file named by `FEEGA_WHISPER_MODEL`, is used instead.

When setup finishes, click again to record. On a Mac where no shipped helper is there, setup also asks you to run `xcode-select --install` if the command line tools are missing. Recognition runs on your computer and no audio leaves it unless you configure a cloud provider. The first time you record, your system asks to allow microphone access: on macOS for "Feega Dictation", on Windows and Linux for your editor or terminal. The button is hidden in Feega Cloud.


## Compact conversations automatically

In the agent settings, under Compact at, choose when a conversation is compacted: 300K, 400K or 500K tokens, a number of your own (250k and 250000 both work, at least 100k), or the agent's limit, which is the default and sets nothing. One choice covers all agents, and each agent can have its own. Choices above the model's context size are hidden. Claude Code, Codex and OpenCode accept the setting. For the others the settings say who decides, and offer no choice.

A choice applies the next time an agent starts; chats already running keep their limit. The context meter in the chat footer shows where the chat compacts and lets you change it for that chat. Helpers start with the chat's choice when it fits their model. If you move a chat to a smaller model, a choice above its size falls back to the agent's limit and the meter says so.

## Feego's look

Each chat has its own face and Italian first name, and keeps them. Renaming a chat replaces the name. The face and name sit at the top of the chat. Click them, then **avatar** to change its shape, colour and face. The project has a face too. Feega writes it in `.feega/face.json` only when you change it. **routines** opens your routines.

## Several chats at once

The two-bubbles button in the header lists every chat, with search, and starts a new one. It shows a dot when another chat is working or waiting. A new chat opens beside the open one, docked if there is room, otherwise floating.

Drag a chat by its header, anywhere but the icons: drop it near the left or right edge to dock it there, or anywhere else to leave it floating. A small line shows above the header when you point at it. With that line focused, the arrow keys dock the chat. Drag the inner edge of a docked chat, or any edge or corner of a floating one, to resize it. A floating panel keeps its size after a reload.

**Open beside** puts a chat in its own panel. A panel floats over the page or docks as a second column beside the main chat or on the other side of the window. Drag a floating panel by its title, or any panel by its header. Closing a panel keeps the chat. A floating chat always stays above docked ones. A chat you float and dock again on the same side goes to the right of the chats already docked there.

In the sidebar, right-click an agent and choose **add chat** to open a new chat beside it. The two become a group. On a group, the new chat joins it; **rename**, **archive** and **delete** are in the menu of each chat inside. On a row that is not on screen, its chat opens first and the others close. `Shift+F10` opens the same menu from the keyboard.

A chat is open in one place only. Where it is already open, every list shows it greyed and marked **open**.

Feego can arrange the panels too. A panel you are using stays put.
