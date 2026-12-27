export const CORE = {
  'writing people files': /inspect\/src\/host\/(file-edits|atomic-write|session-revert|session-undo|session-checkpoints|edit-history|local-guard|page-guard|settings-(path|backup|guard)|agent-runs\/git-worktrees|worktree-|agent-runs\/detached\/supervisor\.test|agent-files)|packages\/boards\/.*files\.test|inspect\/src\/host\/.*(path-guard|file-path)/,
  'sign-in, invites, roles, admin, account': /inspect\/src\/host\/(session-sign-in|sign-in|device-sign-in|oauth-cookies|chrome-session\/(keychain|sign-in))|src\/lib\/server\/.*(auth|invite|admin|account|role|session|sign|login|confirm).*\.test|src\/routes\/.*(auth|login|cli|invite|account|admin|signup|confirm).*\.test|src\/lib\/(admin|apple-sign-in|team)\/.*\.test/,
  'billing, credits, seats, purchases': /src\/lib\/server\/.*(billing|credit|seat|stripe|purchase|revenuecat|plan|price|pricing|grant|usage).*\.test|src\/routes\/.*(billing|stripe|credits|purchase).*\.test|packages\/pricing|mobile\/src\/.*(purchase|credit|iap|store).*\.test/,
  'tenancy, service role, migrations': /src\/lib\/server\/.*(service-role|tenan|org|rls|cross-tenant|migration).*\.test|src\/no-.*\.test|scripts\/(db-migrate|schema|migration|core-tests).*\.test|src\/test\//,
  'source map': /packages\/source-map\//,
  'relay, pairing, cloud saving': /relay\/test\/|packages\/share-protocol|inspect\/src\/host\/(share\/(pairing|seal|relay)|.*relay-link|.*pairing)|src\/lib\/cloud\/.*(save|autosave|snapshot)/,
  'the host survives, telemetry off': /inspect\/src\/host\/.*(telemetry|crash|survive|host-exit|health)|desktop\/src\/main\/(.*(telemetry|crash)|tabs\.test)/,
  'every svelte file compiles': /src\/lib\/svelte-compiles\.test/,
  'edits written once, access and data guards': /inspect\/src\/host\/(session-edit-once|edit-journal|dev-proxy-csrf|session-oauth|share\/p2p\/peer-guard|collections\/collections-host|content\/field-locks|ai\/credits-relay|memory\/memory-(git|wiring)|agent-runs\/(runs-restore|run-router-restore))|inspect\/src\/edit-receipts|inspect\/src\/webview\/(sealed-socket|board-text-edit)|npx\/src\/mcp\/auth|src\/lib\/server\/(cloud-sandbox\/(github-write|restore|clean-live)|cloud-vm\/room-token|cloud\/return-path|mcp\/cors|telemetry\/|cron-outliers\.guard|server-exports\.guard|vercel-crons\.guard)|src\/lib\/(consent|consent-model|analytics-consent)\.test|src\/routes\/(api\/v1\/telemetry|s\/\[id\]\/snapshot|v\/\[token\]|api\/cloud\/projects\/save)/,
  'release packaging': /scripts\/(p2p-addon|package-vsix|build-dictate|dictate-helper|release-skips|tauri-release)\.test/
};

export const isCore = (file) => Object.values(CORE).some((pattern) => pattern.test(file));
