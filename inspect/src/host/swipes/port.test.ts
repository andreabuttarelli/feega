import { describe, expect, it, vi } from 'vitest';
import { CardKind, Decision, single, type DeckCard } from '../../../../packages/swipe-model/src';
import { Source } from './cards';
import { hostPort, outboxHandler, proposalHandler, type SourceHandler } from './port';

const card = (...ids: string[]): DeckCard => ({ ...single({ id: ids[0], kind: CardKind.PageChange, agent: 'a', title: 't', why: 'w', at: 1, groupKey: 'g', yesLabel: 'Yes', preview: { kind: CardKind.PageChange, route: '/', routes: ['/'], files: 1 } }), members: ids });

const handler = (over: Partial<SourceHandler> = {}): SourceHandler => ({ yes: vi.fn(async () => ({ ok: true as const })), no: vi.fn(async () => ({ ok: true as const })), undo: vi.fn(async () => ({ ok: true as const })), ...over });

describe('the host port', () => {
  it('sends each member of a group to the source it came from', async () => {
    const proposals = handler();
    const runs = handler();
    const port = hostPort({ [Source.Proposal]: proposals, [Source.Run]: runs } as never, vi.fn());

    const out = await port.run(card('proposal:a', 'proposal:b', 'run:c'), Decision.Yes);

    expect(out).toEqual({ ok: true });
    expect(proposals.yes).toHaveBeenCalledTimes(2);
    expect(runs.yes).toHaveBeenCalledWith('c');
  });

  it('a no goes to the no of the source', async () => {
    const proposals = handler();

    await hostPort({ [Source.Proposal]: proposals } as never, vi.fn()).run(card('proposal:a'), Decision.No);

    expect(proposals.no).toHaveBeenCalledWith('a');
  });

  it('stops at the first member that fails, says why and puts back what already went', async () => {
    const proposals = handler({ yes: vi.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: 'Hero.svelte changed since' }) });
    const port = hostPort({ [Source.Proposal]: proposals } as never, vi.fn());

    const out = await port.run(card('proposal:a', 'proposal:b', 'proposal:c'), Decision.Yes);

    expect(out).toEqual({ ok: false, reason: 'Hero.svelte changed since' });
    expect(proposals.yes).toHaveBeenCalledTimes(2);
    expect(proposals.undo).toHaveBeenCalledWith('a', Decision.Yes);
  });

  it('reverts every member', async () => {
    const proposals = handler();

    await hostPort({ [Source.Proposal]: proposals } as never, vi.fn()).revert(card('proposal:a', 'proposal:b'), Decision.No);

    expect(proposals.undo).toHaveBeenCalledTimes(2);
  });

  it('change opens the agent chat with the card', () => {
    const open = vi.fn();
    const c = card('proposal:a');

    hostPort({} as never, open).change(c);

    expect(open).toHaveBeenCalledWith(c);
  });

  it('a card from a source nobody handles fails instead of vanishing', async () => {
    const out = await hostPort({} as never, vi.fn()).run(card('flow:x'), Decision.Yes);

    expect(out.ok).toBe(false);
  });
});

describe('the proposal handler', () => {
  it('runs a yes, a no and an undo through the inbox', async () => {
    const inbox = { accept: vi.fn(async () => ({ ok: true as const })), discard: vi.fn(async () => ({ ok: true as const })), undo: vi.fn(async () => ({ ok: true as const })) };
    const handler = proposalHandler(inbox);

    await handler.yes('a');
    await handler.no('b');
    await handler.undo('a', Decision.Yes);

    expect(inbox.accept).toHaveBeenCalledWith('a');
    expect(inbox.discard).toHaveBeenCalledWith('b');
    expect(inbox.undo).toHaveBeenCalledWith('a');
  });

  it('a no the inbox refuses comes back as a refusal with its reason', async () => {
    const inbox = { accept: async () => ({ ok: true as const }), discard: async () => ({ ok: false as const, reason: 'Disk is read only' }), undo: async () => ({ ok: true as const }) };

    expect(await proposalHandler(inbox).no('b')).toEqual({ ok: false, reason: 'Disk is read only' });
  });
});

describe('the outbox handler', () => {
  it('a yes sends, a no throws away, undo of a no restores, undo of a yes is refused', async () => {
    const box = { send: vi.fn(async () => ({ ok: true as const })), discard: vi.fn(async () => undefined), restore: vi.fn(async () => undefined) };
    const handler = outboxHandler(box);

    await handler.yes('m');
    await handler.no('m');
    await handler.undo('m', Decision.No);
    const refused = await handler.undo('m', Decision.Yes);

    expect(box.send).toHaveBeenCalledWith('m');
    expect(box.discard).toHaveBeenCalledWith('m');
    expect(box.restore).toHaveBeenCalledWith('m');
    expect(refused.ok).toBe(false);
  });
});
