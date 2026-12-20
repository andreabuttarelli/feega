import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { Delivery, announce, commandOf, loadNotified, markNotified, toAnnounce } from './announce';
import { proposalLink, proposalTargetOf } from './proposal-link';
import { Os } from './scheduler';

const proposal = (id: string, state = ProposalState.Ready): Proposal => ({ id, agent: 'Designer', project: 'shop', route: '/pricing', line: 'Tightened the hero', variant: 'v', signal: { kind: 'new-commits', fingerprint: id }, state, at: '2026-12-20T10:00:00.000Z' });

describe('the proposal link', () => {
  it('round-trips a folder and a proposal id', () => {
    const link = proposalLink('/work/my shop', 'abc123');

    expect(link.startsWith('feega://proposal?')).toBe(true);
    expect(proposalTargetOf(link)).toEqual({ dir: '/work/my shop', id: 'abc123' });
  });

  it.each(['feega://proposal', 'feega://proposal?dir=relative&id=a', 'feega://proposal?dir=/x&id=../a', 'feega://signin?dir=/x&id=a', 'nope'])('rejects %s', (raw) => {
    expect(proposalTargetOf(raw)).toBeNull();
  });
});

describe('which proposals to announce', () => {
  it('is each ready proposal once: never an announced, accepted or discarded one', () => {
    const all = [proposal('a'), proposal('b'), proposal('c', ProposalState.Accepted), proposal('d', ProposalState.Failed)];

    expect(toAnnounce(all, ['a']).map((p) => p.id)).toEqual(['b']);
  });
});

describe('the announced list on disk', () => {
  it('remembers what was announced', async () => {
    const root = mkdtempSync(join(tmpdir(), 'announce-'));

    expect(await loadNotified(root)).toEqual([]);

    await markNotified(root, ['a']);
    await markNotified(root, ['b', 'a']);

    expect(await loadNotified(root)).toEqual(['a', 'b']);
  });
});

describe('the OS command', () => {
  const alert = { title: 'Feega', body: 'Designer: Tightened "the" hero', link: 'feega://proposal?dir=%2Fw&id=a' };

  it.each([
    [Os.Mac, Delivery.Notify, 'osascript'],
    [Os.Mac, Delivery.Open, 'open'],
    [Os.Linux, Delivery.Notify, 'notify-send'],
    [Os.Linux, Delivery.Open, 'xdg-open'],
    [Os.Windows, Delivery.Notify, 'powershell'],
    [Os.Windows, Delivery.Open, 'cmd']
  ])('%s %s starts %s', (os, delivery, program) => {
    expect(commandOf[os][delivery](alert)[0]).toBe(program);
  });

  it('opens the link itself when asked to open', () => {
    expect(commandOf[Os.Mac][Delivery.Open](alert)).toEqual(['open', alert.link]);
  });

  it('keeps quotes in the text from breaking the notification script', () => {
    const [, , script] = commandOf[Os.Mac][Delivery.Notify](alert);

    expect(script).toContain('Tightened \\"the\\" hero');
  });
});

describe('announcing one proposal', () => {
  it('sends one notification and marks the proposal, so a second pass says nothing', async () => {
    const root = mkdtempSync(join(tmpdir(), 'announce-'));
    const ran: string[][] = [];
    const deps = { os: Os.Linux, root, exec: async (command: string, args: string[]) => void ran.push([command, ...args]) };

    await announce(deps, proposal('a'), Delivery.Notify);
    await announce(deps, proposal('a'), Delivery.Notify);

    expect(ran).toHaveLength(1);
    expect(ran[0][0]).toBe('notify-send');
    expect(await loadNotified(root)).toEqual(['a']);
  });
});
