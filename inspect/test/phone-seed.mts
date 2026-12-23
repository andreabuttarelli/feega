import { cpSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ItemKind as BoardItemKind } from '../../packages/boards/src/model.ts';
import { answer } from '../../packages/boards/src/files.ts';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { AcpId } from '../src/host/ai/acp-agents.ts';
import type { ChatRecord } from '../src/host/ai/ai-chat.ts';
import { ItemKind, type Item } from '../src/host/ai/transcript.ts';
import { chatFiles } from '../src/host/chats/chat-files.ts';
import { nodePlatform } from '../src/host/node-platform.ts';
import { Stored, type Transport } from '../src/host/platform.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';

const PAGE = 'src/routes/+page.svelte';
const OLD_TITLE = 'Plan your launch in an afternoon';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const CHAT_ID = 'phone-e2e-chat';
const BOARD_TITLE = 'Launch board';

const RUN = Date.now().toString(36);
const PROPOSALS = [
  { id: 'p1', agent: 'Designer', route: '/', file: PAGE, from: OLD_TITLE, to: 'Plan it in minutes', line: 'Shortened the hero title to fit one line' },
  { id: 'p2', agent: 'Reviewer', route: '/about', file: 'src/routes/about/+page.svelte', from: '<h1>About</h1>', to: '<h1>About us</h1>', line: 'Named the about page for the people on it' },
  { id: 'p3', agent: 'Writer', route: '/theme', file: 'src/routes/theme/+page.svelte', from: 'Theme and width', to: 'Theme and layout', line: 'Renamed the theme page heading' }
];

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'phone-e2e-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

for (const proposal of PROPOSALS) {
  const made = await createVariant(root, { name: `${RUN}-${proposal.id}`, routes: [proposal.route] });
  await writeOverride(root, made.id, proposal.file, readFileSync(join(root, proposal.file), 'utf8').replace(proposal.from, proposal.to));
  await saveProposal(root, { id: `${RUN}-${proposal.id}`, agent: proposal.agent, project: 'site', route: proposal.route, line: proposal.line, variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString() });
}

const now = Date.now();
const items: Item[] = [
  { kind: ItemKind.User, text: 'Can you tighten the hero title?', context: null },
  { kind: ItemKind.Agent, text: 'The title now fits on one line.' }
];
await chatFiles(root).save({ id: CHAT_ID, agent: AcpId.OpenCode, slug: null, title: 'Tidy the hero', createdAt: now, updatedAt: now }, items);

const platform = nodePlatform({ root, launcher: join(root, 'launcher.cjs'), version: '0.0.0', transport: {} as Transport, print: () => undefined });
await platform.store(Stored.AiChats, [{ id: CHAT_ID, agent: AcpId.OpenCode, title: 'Tidy the hero', createdAt: now, updatedAt: now, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items } satisfies ChatRecord]);

const made = await answer(root, { op: 'create', title: BOARD_TITLE });
if (made.ok && made.board) {
  await answer(root, { op: 'add', board: made.board.id, item: { kind: BoardItemKind.Text, content: 'Launch plan' } });
}

console.log(JSON.stringify({ root, page: PAGE, oldTitle: OLD_TITLE, chat: CHAT_ID, proposals: PROPOSALS.map((proposal) => `${RUN}-${proposal.id}`) }));
