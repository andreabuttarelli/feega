import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { localTools } from '../../npx/src/mcp/local-tools.ts';
import { mcpServer } from '../../npx/src/mcp/server.ts';
import type { CloudDeps } from '../../npx/src/mcp/tools.ts';
import { editorRegistry } from '../src/host/local-bridge/editors.ts';
import { publishLocalTo } from '../src/host/local-bridge/publish.ts';
import type { Platform } from '../src/host/platform.ts';
import { inspectSession } from '../src/host/session.ts';
import { SettingKey } from '../src/settings.ts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const LAUNCHER = fileURLToPath(new URL('../dist/launcher/', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents', 'feega-media', 'agent-loop');
const PAGE = 'src/routes/+page.svelte';
const MAX_ROUNDS = 3;

const root = mkdtempSync(join(tmpdir(), 'agent-loop-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, 'svelte.config.js'), 'export default { kit: {} };\n');
mkdirSync(SHOTS, { recursive: true });

const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const css = (rules: string) => `<svelte:head><style>
  body { margin: 0; font-family: Inter, system-ui, sans-serif; color: #14213d; background: #ffffff; }
  header { display: flex; align-items: center; gap: 24px; padding: 20px 48px; background: #14213d; color: #ffffff; }
  header b { margin-right: auto; font-size: 22px; }
  header a { color: #ffffff; text-decoration: none; }
  .hero { padding: 72px 48px 40px; }
  .hero h1 { font-size: 56px; line-height: 1.05; margin: 0 0 16px; letter-spacing: -1px; }
  .cta { display: inline-block; background: #ff6a1a; color: #ffffff; padding: 14px 28px; border-radius: 12px; text-decoration: none; font-size: 18px; }
  .cards { display: flex; gap: 24px; padding: 24px 48px 72px; }
  .card { flex: 1; background: #f1f4fa; border-radius: 16px; padding: 28px; }
  .card h2 { margin: 0 0 8px; font-size: 22px; }
${rules}
</style></svelte:head>`;

const BODY = (lead: string, docs = '/docs-old') => `<header><b>Northwind</b><a href="/pricing">Pricing</a><a href="${docs}">Docs</a></header>
<section class="hero"><h1>Plan your launch in an afternoon</h1><p class="lead">${lead}</p><a class="cta" href="/pricing">Start free</a></section>
<div class="cards"><div class="card"><h2>Plan</h2><p>Briefs, timelines and assets in one place.</p></div><div class="card"><h2>Ship</h2><p>One checklist, every owner, no surprises.</p></div><div class="card"><h2>Grow</h2><p>See what worked and repeat it.</p></div></div>`;

const BAD_RULES = `  .lead { font-size: 20px; color: #c9cdd6; max-width: 640px; }
  .cards { width: 1100px; }`;
const ROUND_ONE_RULES = `  .lead { font-size: 20px; color: #c9cdd6; max-width: 640px; }
  @media (max-width: 800px) { .cards { flex-direction: column; } .hero h1 { font-size: 36px; } }`;
const ROUND_TWO_RULES = `  .lead { font-size: 20px; color: #4a5568; max-width: 640px; }
  @media (max-width: 800px) { .cards { flex-direction: column; } .hero h1 { font-size: 36px; } .hero, .cards, header { padding-left: 20px; padding-right: 20px; } }
  .cta { background: #c2410c; }`;

write(PAGE, `${BODY('Briefs, timelines and assets for your whole team.')}\n${css(BAD_RULES)}\n`);
write('src/routes/pricing/+page.svelte', '<h1 style="padding:48px">Pricing</h1>\n');
write('DESIGN.md', '# Design rules\n\n- Buttons are orange pills with white text.\n- Body copy is at least 4.5 to 1 against its background.\n');

let seenUrl = '';
const registry = editorRegistry({ dir: mkdtempSync(join(tmpdir(), 'agent-loop-reg-')), alive: () => true });
const platform = { version: '1', launcher: LAUNCHER, send: (m: { kind: string; url?: string }) => { if (m.kind === 'app') { seenUrl = m.url ?? seenUrl; } }, receive: () => undefined, settings: () => ({ [SettingKey.DevCommand]: '' }), stored: () => undefined, store: async () => undefined, log: (line: string) => process.env.PROBE && console.log('log', line), notify: () => undefined, warn: async () => false, localBridge: publishLocalTo(registry) } as unknown as Platform;
const session = inspectSession(platform, root);
await session.start();

const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: 'scripted-agent', version: '0' });
await Promise.all([mcpServer({ cwd: root } as CloudDeps, '0', localTools({ registry, send: fetch, cwd: root, git: async () => '', cloud: 'http://localhost:4700' })).connect(serverSide), client.connect(clientSide)]);

type Content = { type: string; text?: string; data?: string };

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Content[] };
  if (result.isError) {
    throw new Error(`${name}: ${result.content[0].text}`);
  }
  const text = result.content.find((c) => c.type === 'text')?.text;
  const png = result.content.find((c) => c.type === 'image')?.data;
  console.log(`${name}(${JSON.stringify(args)}) -> ${text?.slice(0, 160)}${png ? ` + image ${Buffer.from(png, 'base64').length}B` : ''}`);

  return { data: text ? JSON.parse(text) : null, png };
}

const save = (name: string, png?: string) => png && writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'));

const issuesOf = (check: { issues: { severity: string; kind: string; message: string; src: string | null }[] }) => check.issues.map((i) => `${i.severity} ${i.kind} ${i.src ?? ''} ${i.message}`);

const prompts = await client.listPrompts();
console.log('prompts', prompts.prompts.map((p) => p.name));

const brief = (await call('feega_design', { action: 'brief' })).data;
console.log('brief colours', brief.colours.length, 'rules', brief.rules?.split('\n')[0]);

const base = await call('feega_look', { route: '/', device: 'phone' });
save('01-base-phone', base.png);
const baseDesktop = await call('feega_look', { route: '/', device: 'desktop' });
save('01-base-desktop', baseDesktop.png);
const baseCheck = (await call('feega_check', { route: '/' })).data.check;
console.log(issuesOf(baseCheck).join('\n'));

const variant = (await call('feega_variant', { action: 'create', name: 'Calmer hero', route: '/' })).data as { id: string };
const rounds = [ROUND_ONE_RULES, ROUND_TWO_RULES];
const DOCS_FIXED = '/pricing';
let remaining = baseCheck.issues.length;

for (const [index, rules] of rounds.entries()) {
  if (index >= MAX_ROUNDS) {
    break;
  }
  await call('feega_variant', { action: 'write', id: variant.id, file: PAGE, content: `${BODY(`Briefs, timelines and assets for your whole team.`, index === 0 ? undefined : DOCS_FIXED)}\n${css(rules)}\n` });
  const phone = await call('feega_look', { route: '/', device: 'phone', variant: variant.id });
  if (process.env.PROBE) {
    const html = await (await fetch(seenUrl, { headers: { 'x-feega-variant': variant.id } })).text();
    console.log('variant html has media rule:', html.includes('max-width: 800px'), html.length);
  }
  save(`0${index + 2}-round-${index + 1}-phone`, phone.png);
  const desktop = await call('feega_look', { route: '/', device: 'desktop', variant: variant.id });
  save(`0${index + 2}-round-${index + 1}-desktop`, desktop.png);
  const check = (await call('feega_check', { route: '/', variant: variant.id })).data.check;
  const lines = (desktop.data.look.elements as string[]).filter((e) => e.includes(' low'));
  lines.forEach((l) => console.log('  low:', l));
  issuesOf(check).forEach((l) => console.log("  issue:", l));
  console.log(`round ${index + 1}: ${check.issues.length} issues, ${lines.length} low contrast lines`);
  remaining = lines.length + check.issues.length;
  if (remaining === 0) {
    break;
  }
}

const compared = await call('feega_check', { action: 'compare', variant: variant.id, route: '/', device: 'phone' });
save('05-compare-phone', compared.png);
const comparedDesktop = await call('feega_check', { action: 'compare', variant: variant.id, route: '/' });
save('05-compare-desktop', comparedDesktop.png);

const listed = (await call('feega_variant', { action: 'list' })).data;
const untouched = readFileSync(join(root, PAGE), 'utf8').includes('width: 1100px');
console.log('variants left for the human:', listed.variants.map((v: { name: string; files: string[] }) => `${v.name} ${v.files}`));
console.log('base file untouched:', untouched, '| issues left:', remaining);

await session.stop();
if (!untouched || listed.variants.length !== 1 || remaining !== 0) {
  process.exitCode = 1;
}
