import { describe, expect, it } from 'vitest';
import { CardKind, Decision, Step, UndoStep, single, type DeckCard, type DeckPort, type Settled } from '../../../packages/swipe-model/src';
import { Inbox } from './inbox';

const card = (id: string, kind = CardKind.PageChange): DeckCard =>
  single({
    id,
    kind,
    agent: 'Designer',
    title: id,
    why: '',
    at: 0,
    groupKey: id,
    yesLabel: 'Apply',
    preview: { kind: CardKind.PageChange, route: '/', routes: ['/'], files: 1 }
  });

const port = () => {
  const ran: Array<[string, Settled]> = [];
  const reverted: string[] = [];
  let canRevert = true;

  const mock: DeckPort = {
    run: async (held, decision) => (ran.push([held.id, decision]), { ok: true }),
    revert: async (held) => (canRevert ? (reverted.push(held.id), { ok: true }) : { ok: false, reason: 'sent' }),
    change: () => undefined
  };

  return { mock, ran, reverted, stopRevert: () => void (canRevert = false) };
};

describe('Inbox', () => {
  it('decides on any request by id, not only the first', async () => {
    const { mock, ran } = port();
    const inbox = new Inbox([card('a'), card('b'), card('c')], mock);

    expect(inbox.decide('b', Decision.Yes)).toBe(Step.Moved);
    expect(inbox.items().map((one) => one.id)).toEqual(['a', 'c']);
    expect(ran).toEqual([['b', Decision.Yes]]);

    expect(await inbox.undo()).toBe(UndoStep.Undone);
    expect(inbox.items().map((one) => one.id)).toEqual(['a', 'b', 'c']);
  });

  it('finds a request by bare member id from a deep link', () => {
    const { mock } = port();
    const linked: DeckCard = { ...card('mac|p1'), members: ['mac|p1'] };
    const inbox = new Inbox([linked], mock);

    expect(inbox.find('p1')?.id).toBe('mac|p1');
    expect(inbox.decide('p1', Decision.No)).toBe(Step.Moved);
    expect(inbox.items()).toEqual([]);
  });

  it('asks for confirmation before approving kinds that leave the computer', () => {
    const { mock, ran } = port();
    const outside = card('mail', CardKind.Outside);
    const inbox = new Inbox([card('a'), outside], mock);

    expect(inbox.decide('mail', Decision.Yes)).toBe(Step.NeedsConfirm);
    expect(inbox.confirmingId()).toBe('mail');
    expect(ran).toEqual([]);

    expect(inbox.confirm('mail')).toBe(Step.Moved);
    expect(inbox.confirmingId()).toBeNull();
    expect(ran).toEqual([['mail', Decision.Yes]]);
    expect(inbox.items().map((one) => one.id)).toEqual(['a']);
  });

  it('moves a deferred request to the end and keeps it there across syncs, even when alone', async () => {
    const { mock } = port();
    const inbox = new Inbox([card('a'), card('b'), card('c')], mock);

    expect(inbox.decide('a', Decision.Later)).toBe(Step.Moved);
    expect(inbox.items().map((one) => one.id)).toEqual(['b', 'c', 'a']);

    inbox.sync([card('a'), card('b'), card('c')]);
    expect(inbox.items().map((one) => one.id)).toEqual(['b', 'c', 'a']);

    expect(await inbox.undo()).toBe(UndoStep.Undone);
    expect(inbox.items().map((one) => one.id)).toEqual(['a', 'b', 'c']);

    const singleInbox = new Inbox([card('only')], mock);
    expect(singleInbox.decide('only', Decision.Later)).toBe(Step.Moved);
    expect(singleInbox.items().map((one) => one.id)).toEqual(['only']);
  });

  it('refuses undo after the decision was already sent', async () => {
    const { mock, stopRevert } = port();
    const inbox = new Inbox([card('a')], mock);

    inbox.decide('a', Decision.Yes);
    stopRevert();

    expect(await inbox.undo()).toBe(UndoStep.Failed);
    expect(inbox.items()).toEqual([]);
  });
});
