# Claude directory submission: Feega

## Checklist per te (italiano)

Prima di aprire il portale:

1. Fai il release dev verso main. Il plugin si valida dal repo pubblico `andreabuttarelli/feega`, ramo `main`, e il branch `feat/claude-directory` va prima in dev. Non mergiare senza il tuo ok.
2. In produzione controlla che `GITHUB_APP_PRIVATE_KEY` e `GITHUB_APP_ID` siano impostati su Vercel. Senza, `read_file` e `edit_file` rispondono "The Feega GitHub App is not configured". In locale non ci sono, quindi quei due tool non sono stati provati fino a GitHub (vedi Readiness).
3. Controlla che test@dazero.co abbia GitHub collegato all'app Feega sul repo `feega-test/mcp-live-demo` (progetto `app`). I reviewer chiederanno l'accesso per email: rispondi da support@feega.app, mai credenziali nel portale.
4. In Claude (claude.ai, piano a pagamento) aggiungi il connettore a mano: Impostazioni, Connettori, Aggiungi connettore personalizzato, `https://oh.feega.app/mcp`. Chiama ogni tool da una chat. Il portale lo chiede a "Test & launch".

Nel portale, claude.ai/directory/manage, due invii separati:

Invio 1, connettore:
1. Submit new, poi **MCP connector**.
2. Connection: incolla `https://oh.feega.app/mcp`. Lascia "Universal URL".
3. Tools: controlla che i 7 tool appaiano con titolo e hint (nessun flag di errore). 6 sono read-only e `edit_file` è in scrittura.
4. Listing: incolla Nome, Una riga, Descrizione, categorie, URL documentazione, privacy, supporto, icona (`plugins/feega/.claude-plugin/icon.png`, 512x512), slug `feega`. Lo slug è permanente.
5. Use cases: incolla i campi della sezione "Use cases" sotto.
6. Company: Feega, https://www.feega.app, contatto primario support@feega.app.
7. Authentication: Always required, metodo OAuth sign-in con DCR (client registrato da Claude). Non inserire client ID o secret: servono solo per "Anthropic-held client credentials" e qui non servono.
8. Data handling: API propria. Nessun dato sanitario, nessun contenuto sponsorizzato.
9. Test & launch: conferma di aver provato ogni tool. Non mettere credenziali.
10. Compliance: spunta le sette dichiarazioni (sono tue da leggere e accettare).
11. Review and submit.

Invio 2, plugin (dopo che il connettore è inviato):
1. Submit new, poi **Plugin bundle**.
2. Source: Repository `andreabuttarelli/feega`, Plugin path `plugins/feega`, Branch `main`. Se il portale non ha GitHub collegato, collegalo (serve push access al repo).
3. Validate. Risolvi i Blocks se ce ne sono, rivalida.
4. Listing details: letti da `plugin.json` e README, non si compilano.
5. Data handling: usa le risposte della sezione "Plugin: data handling" sotto.
6. Compliance: email di contatto support@feega.app, spunta le quattro dichiarazioni.
7. Review and submit: lascia "GitHub push webhook", poi Submit for review. Imposta il webhook (serve admin sul repo) se vuoi gli aggiornamenti al push.

Dopo l'invio: il plugin punta allo stesso URL del connettore (`https://oh.feega.app/mcp`).

---

## State of the code

- Branch `feat/claude-directory`, cut from `origin/dev` (747a03002).
- The repo `andreabuttarelli/feega` is public, default branch `main`. `plugins/feega` is on `main` today (version 0.3.0). The changes of this branch reach `main` only with a release.
- OAuth: dynamic client registration works for Claude. No Anthropic-held client credentials needed. See "OAuth verdict".

## Tools (as returned by tools/list)

| Tool | Title | readOnlyHint | destructiveHint | idempotentHint | openWorldHint |
|---|---|---|---|---|---|
| `list_projects` | List projects | true | not set | true | false |
| `project_activity` | Project activity | true | not set | true | false |
| `read_file` | Read file | true | not set | true | true |
| `edit_file` | Edit file | false | true | false | true |
| `selection` | Current selection | true | not set | true | false |
| `changes` | Session changes | true | not set | true | false |
| `screenshot` | Preview screenshot | true | not set | true | false |

`openWorldHint` is true for the two tools that reach GitHub. Annotations are returned through `tools/list` by the MCP SDK in use (verified over HTTP, see Readiness).

A test fails if a tool has no title, no hint, both hints, or a description that tells Claude to call another tool (`src/lib/server/mcp/tools.test.ts`, "directory review").

## OAuth verdict

- Discovery: `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server` exist. An unauthenticated call to `/mcp` returns `401` with `WWW-Authenticate: Bearer resource_metadata=...`. `resource` equals `https://oh.feega.app/mcp`.
- Registration: DCR at `/oauth/register` accepts `https` redirect URIs and loopback `http`. `https://claude.ai/api/mcp/auth_callback` registers and completes the code flow (run in Readiness). Claude Code loopback redirects register as well, because it falls back to DCR.
- PKCE S256 required. Public clients only (`token_endpoint_auth_method: none`). Token endpoint takes `application/x-www-form-urlencoded`. Refresh tokens rotate. Errors use `invalid_grant`. Scope `mcp`. Access token 1 hour, refresh 30 days.
- Verdict: Anthropic-held client credentials are NOT needed. In the portal, choose OAuth with DCR.
- Known cost: DCR makes Claude register a new client on every fresh connection, so the table of registered clients grows. Client ID Metadata Documents would avoid it. Not blocking.

## Security status (relay audit F-04, F-11)

`read_file` and `edit_file` on dev go straight to GitHub through the Feega GitHub App. They do not go through the live relay. The relay path with host-side writes (`feat/mcp-live-session`) is NOT on dev and NOT in this submission. `selection`, `changes` and `screenshot` only read from an open session.

Applied here, test first:

- Role check: `edit_file` needs `owner`, `admin` or `member` in the project's org. A viewer is refused. New `editOrgIds` on the caller, `dbEditOrgIds` in `src/lib/server/mcp/ports-db.ts`.
- Path guard, `src/lib/server/mcp/path-guard.ts`, one rule table. Lower-cases, normalises to NFC, converts backslashes, refuses `..`, `:`, trailing dot or space. Never read or written: `.env*`, `.git/`, `.aws/`, `.ssh/`, `.envrc`, `.dev.vars`, SSH and `.pem` and `.key` files. Never written: `.github/`, `.vscode/`, `.husky/`, `.devcontainer/`, `package.json`, `.npmrc`, `.yarnrc*`, `.gitlab-ci.yml`.

Remaining before `feat/mcp-live-session` merges (not blockers for this submission): host approval for remote writes, project binding by repo origin, host-side denylist on the relay path. Open items of the same audit that are not MCP: F-01 (critical, relay binary frames) must be fixed before the Live link is promoted. It does not affect the connector, but a reviewer who follows the docs sees the Live link.

## Blockers and open points

1. Production needs the Feega GitHub App private key. Local env has none, so `read_file` and `edit_file` were proved only with a stubbed GitHub client (16 tests in `github-repo.test.ts`), not against GitHub.
2. Changes reach `main` only with a release, and the plugin validation reads `main`. Alternative: set the tracked branch to `dev` in the portal for the first validation.
3. Privacy policy was missing the connector. Added to `landing/src/lib/site/legal/privacy.html` (data, storage, recipients, retention). It is live only after the landing deploys, and the portal asks for the URL.
4. Reviewers will open the connector with the test account. The account has the project `app` (repo `feega-test/mcp-live-demo`). `selection`, `changes` and `screenshot` answer "Nothing is open" unless someone has the project open. Tell reviewers to open `oh.feega.app/app` on the project before they call them, or expect that answer.
5. The statement "file contents are not stored" is based on the code paths read (no logging or persistence in `src/lib/server/mcp`). Vercel and Cloudflare request logs exist at the platform level. Check you accept the wording.

## Readiness: local run, test@dazero.co

Script: `scripts/mcp-readiness.mjs`. Local dev server on :5190 (not :4700 or :5173), sign-in by magic link as test@dazero.co only, then DCR, authorize with the Claude callback, token, refresh, and every tool through the MCP SDK Streamable HTTP client. Date 2026-12-05.

| Step | Result |
|---|---|
| Register client (Claude callback, public) | 201, client id issued, auth method `none` |
| Authorize, allow | redirect to the Claude callback with a code |
| Token exchange | access token, refresh token, `expires_in` 3600 |
| `tools/list` | 7 tools, all with `title` and the annotations above |
| `list_projects` | ok, returns the projects of the account (`app`, repo `feega-test/mcp-live-demo`, branch `main`) |
| `project_activity` | ok, last editor Test Account, presence empty |
| `read_file` `package.json` | refused: "The Feega GitHub App is not configured on this server." (no key locally) |
| `read_file` `.env` | refused: "Feega does not read .env through MCP." |
| `edit_file` `README.md` | refused: GitHub App not configured (no key locally), nothing written |
| `edit_file` `package.json` | refused: "Feega does not write package.json through MCP." |
| `selection`, `changes`, `screenshot` | ok, "Nothing is open to ask..." (no open session) |
| `project_activity` unknown project | error: "Project ... not found in your teams." |
| Refresh token | new access token issued |

Not proved locally: a real read and a real commit through GitHub, and a live answer from an open session. Do both once in Claude against production before submitting.

Tests: `npx vitest run src/lib/server/mcp` (140 pass), `landing` legal tests (6 pass), `claude plugin validate plugins/feega` and `claude plugin validate .` pass.

---

## Submission 1: MCP connector

### Connection

- Server URL: `https://oh.feega.app/mcp`
- URL option: Universal URL

### Listing

Name (max 100):

```
Feega
```

One-liner (max 200):

```
Let Claude list your Feega projects, read and edit code in their GitHub repos, and see the element you selected in an open Feega session.
```

Description (max 2000):

```
Feega is a visual editor that works inside your codebase. You select an element in your running app, edit it, and the change lands in the source as a Tailwind class or a CSS rule. This connector gives Claude access to your Feega projects, so you can work on them from Claude on desktop, web or phone.

With the connector, Claude can:

- List the projects of your Feega teams, with repo, branch and last edit.
- Show who is working on a project right now, and who edited it last.
- Read a file from the project's GitHub repo, on its branch.
- Commit a change to the project's branch, with a clear commit message.
- Tell you which element you have selected in an open Feega session, by file and line, with its styles.
- Show the edits made so far in an open session, and a screenshot of its preview.

You sign in to Feega with OAuth the first time. Claude then acts as you, only on the projects of the teams you belong to, and only on GitHub repos where you installed the Feega GitHub App. Viewers of a team can read but not edit. Claude never reads secret files such as .env, and never writes to files that run code or hold settings, such as package.json, .npmrc or CI configuration.

Six tools are read only. One tool, edit_file, writes a commit, and Claude asks before it runs it. File contents, edits and screenshots pass through Feega to answer your request and are not stored. Disconnect any time in Claude, and your tokens stop working.

Feega is made by Andrea Buttarelli. Support: support@feega.app.
```

Categories (1 to 5):

- Developer tools
- Design
- Productivity

(Pick the closest names the portal offers.)

Documentation URL:

```
https://docs.feega.app/more/use-feega-from-claude/
```

Privacy policy URL:

```
https://www.feega.app/privacy
```

Support contact:

```
support@feega.app
```

Icon: `plugins/feega/.claude-plugin/icon.png` (PNG, 512 x 512).

Slug (permanent):

```
feega
```

### Use cases

Primary use cases:

```
Ask Claude what is going on in your Feega projects: which projects you have, who is working on one, and what changed in an open session.
Have Claude read the source of a project and commit a small change, for example a copy fix or a style tweak, from your phone.
Ask Claude about the element you just selected in Feega, so it edits the right file and line instead of guessing.
```

Prerequisites:

```
A Feega account (free, sign in with Google or GitHub at oh.feega.app). A project in one of your Feega teams. For read_file and edit_file, the Feega GitHub App installed on the project's GitHub repo and GitHub connected in your Feega account settings. For selection, changes and screenshot, the project open in Feega, either on your computer with a Live link or in the browser at oh.feega.app/app.
```

Reads or writes: both. Six tools read, `edit_file` writes.

### Company

- Company name: Feega
- Website: https://www.feega.app
- Primary contact: support@feega.app

### Authentication

- Authentication requirement: Always required
- Method: OAuth sign-in, Claude registers itself with Dynamic Client Registration
- OAuth client: no Anthropic-held credentials, leave client ID and secret empty
- Redirect URI that Feega accepts: `https://claude.ai/api/mcp/auth_callback`, and loopback `http` for Claude Code
- Scope: `mcp`

### Data handling

- The underlying API is: our own. Feega's own API, plus GitHub's API called with the user's own authorization through the Feega GitHub App.
- Personal health data: no
- Sponsored content: no

### Test and launch

Account instructions for reviewers (paste only this, no credentials):

```
A test account with sample data exists. Email support@feega.app to get access and we will send a sign-in link. The account owns a project named "app" backed by a small GitHub repo, with the Feega GitHub App installed. list_projects, project_activity, read_file and edit_file work right away. selection, changes and screenshot need the project open in Feega, so open https://oh.feega.app/app and the project "app" first, otherwise they answer that nothing is open.
```

Confirmation: you ran every tool as a custom connector in Claude. Do it before ticking.

### Allowed link URIs

None. No tool uses `ui/open-link`. Leave the list empty.

### Compliance

Seven acknowledgments, tick all after reading them. Facts for them:

- No financial transactions, no AI media generation, no conversation data collection by Feega.
- Prompt injection: `read_file` returns file contents from the user's own repo. The tool descriptions do not tell Claude to call other tools.
- Public documentation: yes, the documentation URL above.

---

## Submission 2: Plugin bundle

### Source

- Repository: `andreabuttarelli/feega` (public, https://github.com/andreabuttarelli/feega)
- Plugin path: `plugins/feega`
- Branch or tag: `main`

### Listing details (read from the repo, not typed)

- Name: `feega`, displayName `Feega`, version `0.4.0`
- Description: from `plugins/feega/.claude-plugin/plugin.json`
- README: `plugins/feega/README.md` (what it does, data, privacy policy, support)
- License: Apache-2.0, `plugins/feega/LICENSE`
- Privacy policy: `https://www.feega.app/privacy` (`privacyPolicyUrl` in plugin.json)
- MCP config: `plugins/feega/.mcp.json`, type `http`, url `https://oh.feega.app/mcp`, the same URL as the connector. No `npx` launcher in the bundle.
- Skill: `plugins/feega/skills/feega/SKILL.md`. Command: `plugins/feega/commands/feega.md`.

### Plugin: data handling

- Reads or stores personal data: the plugin itself, no. Through the connector, Feega receives your account identity and the OAuth tokens (hashed), and passes file contents through to answer Claude without storing them.
- Sends data to services other than its declared connectors: no. The only host is `oh.feega.app`.
- Retention: sign-in codes 10 minutes, access tokens 1 hour, refresh tokens 30 days or until you remove the connector.
- Intended for people under 18: no. Feega is for people aged 16 or over, and the plugin targets developers.

### Compliance

- Contact email: support@feega.app
- Tick all four acknowledgments.
- New versions: GitHub push webhook (default).

### Local validation

```
claude plugin validate plugins/feega   passes, host oh.feega.app, no directory notes
claude plugin validate .               passes (marketplace.json, version 0.4.0)
```
