# feega

Design your running web app in the browser. Click an element, change its colour, spacing, font
or text, and the edit lands in your source: a Tailwind class when the project uses Tailwind, a
rule in the component's own stylesheet otherwise. Account optional: sign in to unlock sync and sharing. No copy of your code leaves your machine unless you share a live link. Feega sends anonymous usage stats; [see what is sent and turn it off](https://docs.feega.app/integrations/telemetry/) with `FEEGA_TELEMETRY=0`.

Same editor, two ways to run it: `npx feega` in the browser, or the Feega extension inside VS Code.

```bash
cd my-app
npx feega
```

Feega finds the app, starts its dev server and opens the editor in your browser.

## Share live

Share the running app with a link. Teammates open it in the browser with nothing to install, as viewers by default; you make a signed-in person an editor. Their edits land in your source as reviewable diffs. Viewers are free. Live share and editing together are part of Feega Cloud.

## Usage

```
npx feega [dir] [--port N] [--no-open]
```

| Option | |
|---|---|
| `dir` | the app folder (default: the current one). With several apps inside, Feega asks which |
| `--port N` | port of the editor (default: a free one) |
| `--no-open` | print the editor URL instead of opening the browser |
| `--help`, `--version` | |

Ctrl+C stops the editor and the dev server.

- **Frameworks**: SvelteKit, Vite (React, Vue, Svelte), React Router, Next.js, Nuxt, Astro and
  more. The dev command is detected from `package.json`.
- **Undo, redo, Changes**: every edit is a step you can undo or revert from the Changes tab.
- **Open in editor**: opens the source in VS Code at the line (`code -g`), else `$VISUAL` /
  `$EDITOR`, else prints the path.
- **Settings**: `.feega/settings.json` in the app folder (styling mode, dev command, default
  device). `.feega/state.json` keeps the editor layout and edit history: add `.feega/` to
  `.gitignore` if you do not want it committed.

Node 20 or newer.

## VS Code

The same editor runs inside VS Code:
[Feega](https://marketplace.visualstudio.com/items?itemName=andreabuttarelli.feega).

## Support

- Star on GitHub: https://github.com/andreabuttarelli/feega
- Support with a coffee: https://buy.stripe.com/5kQ00k2A97C08sd94LeME07
- Issues: https://github.com/andreabuttarelli/feega/issues

Apache-2.0
