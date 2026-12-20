import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createVariant, listVariants, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { ToHost, ToView, type HostMessage } from '../../messages';
import { editorServer, SocketOrigin, type EditorServer } from '../editor-server';
import { pageVariants } from '../page-variants';
import { proposalInbox } from '../proposals/inbox';
import { ProposalState } from '../proposals/proposal';
import { saveProposal } from '../proposals/proposal-store';
import { lanAddress } from './phone-server';

const HERO = 'src/Hero.svelte';
const BEFORE = '<h1>Hi</h1>\n';
const AFTER = '<h1>Bold</h1>\n';

let server: EditorServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

async function proposalProject(proposals: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'phone-proposals-'));
  mkdirSync(dirname(join(root, HERO)), { recursive: true });
  writeFileSync(join(root, HERO), BEFORE);
  const variants = pageVariants({
    root: () => root,
    upstream: () => null,
    supported: () => true,
    proxy: async () => ({ url: 'http://x', close: () => undefined }),
    write: async (_, changes) => {
      changes.forEach((change) => writeFileSync(join(root, change.path), change.after));

      return { ok: true } as never;
    }
  });
  const inbox = proposalInbox(() => root, { has: async (id) => (await listVariants(root)).some((m) => m.id === id), apply: variants.apply, discard: variants.discard });
  for (const id of proposals) {
    const made = await createVariant(root, { name: id, routes: ['/'] });
    await writeOverride(root, made.id, HERO, AFTER);
    await saveProposal(root, { id, agent: 'Designer', project: 'site', route: '/', line: 'Bolder hero', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: '2026-12-17T10:00:00.000Z' });
  }

  return { root, inbox };
}

const SAME_ORIGIN = (url: string) => ({ origin: url.slice(0, -1) });

async function pairedPhone(url: string) {
  await fetch(`${url}phone-pairing/enable`, { method: 'POST', headers: SAME_ORIGIN(url) });
  const { offer } = await (await fetch(`${url}phone-pairing/state`)).json();
  const { session } = await (await fetch(`http://${offer.host}:${offer.port}/pair`, { method: 'POST', body: JSON.stringify({ token: offer.token }) })).json();
  const socket = new WebSocket(`ws://${offer.host}:${offer.port}/phone?session=${session}`);
  const heard: any[] = [];
  socket.on('message', (data) => heard.push(JSON.parse(String(data))));
  await new Promise((resolve, reject) => (socket.once('open', resolve), socket.once('error', reject)));

  return { socket, heard };
}

const until = async (done: () => boolean) => {
  for (let tries = 0; tries < 100 && !done(); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

const hostWith = async (inbox: ReturnType<typeof proposalInbox>) => {
  server = await editorServer('.', 0, SocketOrigin.Own);
  const live = server;
  live.transport.receive(async (message: HostMessage) => {
    const verdicts: Record<string, (id: string) => Promise<unknown>> = { [ToHost.ProposalAccept]: inbox.accept, [ToHost.ProposalDiscard]: inbox.discard };
    const decide = verdicts[message.kind];
    if (!decide) {
      return;
    }

    await decide((message as { id: string }).id);
    live.transport.send({ kind: ToView.Proposals, proposals: await inbox.ready() } as never);
  });
};

describe.skipIf(lanAddress() === null)('a phone deciding proposals over its own socket', () => {
  it('accepting from the phone writes the variant into the project files', async () => {
    const { root, inbox } = await proposalProject(['p1']);
    await hostWith(inbox);
    const phone = await pairedPhone(server!.url);

    phone.socket.send(JSON.stringify({ kind: ToHost.ProposalAccept, id: 'p1' }));
    await until(() => phone.heard.some((m) => m.kind === ToView.Proposals));

    expect(readFileSync(join(root, HERO), 'utf8')).toBe(AFTER);
    expect(phone.heard.find((m) => m.kind === ToView.Proposals).proposals).toEqual([]);
    phone.socket.close();
  });

  it('discarding from the phone leaves the project files alone', async () => {
    const { root, inbox } = await proposalProject(['p1']);
    await hostWith(inbox);
    const phone = await pairedPhone(server!.url);

    phone.socket.send(JSON.stringify({ kind: ToHost.ProposalDiscard, id: 'p1' }));
    await until(() => phone.heard.some((m) => m.kind === ToView.Proposals));

    expect(readFileSync(join(root, HERO), 'utf8')).toBe(BEFORE);
    expect(phone.heard.find((m) => m.kind === ToView.Proposals).proposals).toEqual([]);
    phone.socket.close();
  });
});
