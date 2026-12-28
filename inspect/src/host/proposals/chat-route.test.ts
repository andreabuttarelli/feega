import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { chatProposals } from './chat-route';
import { listProposals } from './proposal-store';

it('keeps the chat that asked for the change, so the phone can show the card there', async () => {
  const root = mkdtempSync(join(tmpdir(), 'chat-route-'));
  const proposals = chatProposals({ root: () => root, route: () => '/', supported: () => true, newId: () => 'p1', now: () => '2026-12-28T10:00:00.000Z' });

  await proposals.write('c1', 'Designer', 'src/Hero.svelte', '<h1>Bold</h1>\n');

  expect((await listProposals(root)).map((proposal) => proposal.chat)).toEqual(['c1']);
});
