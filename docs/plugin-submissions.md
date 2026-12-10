# Plugin marketplace submissions

All need an account or a form, so the founder does them. Logo for every one:
`plugins/feega/.claude-plugin/icon.png` (512x512 PNG). Raw URL:
`https://raw.githubusercontent.com/andreabuttarelli/feega/main/plugins/feega/.claude-plugin/icon.png`.
Submit only after the plugin files are on `main` of `andreabuttarelli/feega`.

Common fields:

| Field | Value |
|---|---|
| Name | `feega` (display: Feega) |
| One line | Design in your codebase. |
| Description | Set up a web project for Feega visual editing, start the editor, and write markup Feega can edit back into source. |
| Author | Andrea Buttarelli, https://www.feega.app |
| Homepage | https://docs.feega.app |
| Repository | https://github.com/andreabuttarelli/feega |
| License | Apache-2.0 |
| Privacy | https://www.feega.app/privacy |
| Support | support@feega.app |
| Keywords | design, visual-editor, vite, nextjs, sveltekit, tailwind, vscode |
| MCP URL | `https://oh.feega.app/mcp` (OAuth, dynamic client registration) |
| Local MCP | `npx -y feega mcp` |

## Cursor marketplace

- URL: https://cursor.com/marketplace/publish
- Paste: repository `https://github.com/andreabuttarelli/feega`, plugin path `plugins/feega`.
- Manifest read: `plugins/feega/.cursor-plugin/plugin.json`. Marketplace file: `.cursor-plugin/marketplace.json`.
- Logo: the icon above (`logo` in the manifest already points at it).

## Antigravity partner form

- URL: https://antigravity.google/docs/build-plugins (partner submission link is on that page).
- Paste: name `feega`, displayName `Feega`, version `0.4.0`, description from the table, author, homepage, repository, license.
- Source folder: `plugins/feega`, manifest `.antigravity-plugin/plugin.json`, MCP `mcp_config.json`.
- Logo: the icon above (at least 128x128).
- Not validated with `agy plugin validate`: the installer was not run. Run it first: `agy plugin validate --strict plugins/feega`.

## Kiro curated directory

- URL: https://kiro.dev/powers (the Powers panel in Kiro lists the curated ones). The submission channel is not documented on the Kiro pages read: use the contact on that page.
- Paste: power URL `https://github.com/andreabuttarelli/feega/tree/main/plugins/feega`, name `feega`, description from the table, keywords, author.
- Files: `plugins/feega/POWER.md`, `plugins/feega/mcp.json`.
- Logo: the icon above.

## Cline marketplace

- URL: https://github.com/cline/mcp-marketplace/issues/new (open the repo's Issues, choose the MCP server submission template; not re-checked by a fetch).
- Paste: GitHub URL `https://github.com/andreabuttarelli/feega`, logo (400x400 PNG, resize the icon), and the reason: "Feega edits a running web app visually and writes the change to source. Its MCP server lists projects, reads files, commits edits and returns the selected element."
- Setup text for Cline: remote server `https://oh.feega.app/mcp`, OAuth sign-in; local `npx -y feega mcp`.

## Official MCP registry

- URL: https://registry.modelcontextprotocol.io (publish with `mcp-publisher`, needs a GitHub login).
- Server name: `io.github.andreabuttarelli/feega`.
- `server.json` fields: `description` from the table, `repository.url` the repo, `version` `0.4.0`, `remotes`: `[{"type":"streamable-http","url":"https://oh.feega.app/mcp"}]`, `websiteUrl` https://docs.feega.app.
- Logo: not part of `server.json`.
