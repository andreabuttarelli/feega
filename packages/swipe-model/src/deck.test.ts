import { describe, expect, it, vi } from 'vitest';
import type { DeckCard } from './card';
import { Deck, Step, UndoStep, type DeckPort, type Outcome } from './deck';
import { CardKind, Decision } from './kind-rules';

const card = (id: string, kind: CardKind = CardKind.PageChange): DeckCard => ({
  id,
  kind,
  agent: 'Mira',
  title: id,
  why: 'why',
  at: 1,
  groupKey: id,
  yesLabel: 'Yes',
  preview: { kind: CardKind.Problem, screen: '/', broke: '', fix: '' } as DeckCard['preview'],
  members: [id]
});

const port = (run: Outcome = { ok: true }, revert: Outcome = { ok: true }) => ({
  run: vi.fn(async () => run),
  revert: vi.fn(async () => revert),
  change: vi.fn()
}) satisfies DeckPort;

describe('deciding', () => {
  it('a yes applies the card and the next one is current at once', async () => {
    const p = port();
    const deck = new Deck([card('a'), card('b')], p);

    expect(deck.decide(Decision.Yes)).toBe(Step.Moved);
    expect(deck.current()?.id).toBe('b');
    await deck.idle();

    expect(p.run).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), Decision.Yes);
    expect(deck.progress()).toEqual({ done: 1, total: 2 });
  });

  it('a failure brings the card back saying what happened', async () => {
    const deck = new Deck([card('a'), card('b')], port({ ok: false, reason: 'The file changed on disk' }));

    deck.decide(Decision.Yes);
    await deck.idle();

    expect(deck.current()?.id).toBe('a');
    expect(deck.failureOf('a')).toBe('The file changed on disk');
    expect(deck.progress().done).toBe(0);
  });

  it('later sends the card to the back and applies nothing', () => {
    const p = port();
    const deck = new Deck([card('a'), card('b')], p);

    deck.decide(Decision.Later);

    expect(deck.current()?.id).toBe('b');
    expect(deck.upNext().map((c) => c.id)).toEqual(['a']);
    expect(p.run).not.toHaveBeenCalled();
  });

  it('later on the only card empties the deck instead of keeping it in front', () => {
    const deck = new Deck([card('a')], port());

    deck.decide(Decision.Later);

    expect(deck.current()).toBeNull();
    expect(deck.upNext()).toEqual([]);
  });

  it('undoing a later on the only card brings it back', async () => {
    const deck = new Deck([card('a')], port());

    deck.decide(Decision.Later);
    await deck.undo();

    expect(deck.current()?.id).toBe('a');
  });

  it('change opens the agent chat and keeps the card in place', () => {
    const p = port();
    const deck = new Deck([card('a')], p);

    expect(deck.decide(Decision.Change)).toBe(Step.OpenedChat);
    expect(p.change).toHaveBeenCalledOnce();
    expect(deck.current()?.id).toBe('a');
  });

  it('the changed card replaces the old one', () => {
    const deck = new Deck([card('a')], port());

    deck.replace('a', { ...card('a'), title: 'Changed' });

    expect(deck.current()?.title).toBe('Changed');
  });
});

describe('danger', () => {
  it('a yes on what leaves the computer asks first and sends nothing', () => {
    const p = port();
    const deck = new Deck([card('mail', CardKind.Outside)], p);

    expect(deck.decide(Decision.Yes)).toBe(Step.NeedsConfirm);
    expect(deck.confirming()).toBe(true);
    expect(p.run).not.toHaveBeenCalled();
  });

  it('repeating the yes gesture never confirms', () => {
    const p = port();
    const deck = new Deck([card('mail', CardKind.Outside)], p);

    deck.decide(Decision.Yes);
    deck.decide(Decision.Yes);

    expect(p.run).not.toHaveBeenCalled();
  });

  it('only the explicit confirm sends', async () => {
    const p = port();
    const deck = new Deck([card('mail', CardKind.Outside)], p);

    deck.decide(Decision.Yes);
    deck.confirm();
    await deck.idle();

    expect(p.run).toHaveBeenCalledOnce();
  });

  it('confirm without asking does nothing', () => {
    const p = port();
    const deck = new Deck([card('mail', CardKind.Outside)], p);

    expect(deck.confirm()).toBe(Step.Nothing);
    expect(p.run).not.toHaveBeenCalled();
  });

  it('a no drops the question', () => {
    const deck = new Deck([card('mail', CardKind.Outside), card('b')], port());

    deck.decide(Decision.Yes);
    deck.decide(Decision.No);

    expect(deck.confirming()).toBe(false);
  });
});

describe('undo', () => {
  it('reverts the last yes for real and brings the card back', async () => {
    const p = port();
    const deck = new Deck([card('a'), card('b')], p);

    deck.decide(Decision.Yes);

    expect(await deck.undo()).toBe(UndoStep.Undone);
    expect(p.revert).toHaveBeenCalledOnce();
    expect(deck.current()?.id).toBe('a');
    expect(deck.progress().done).toBe(0);
  });

  it('puts a later card back in front without calling the host', async () => {
    const p = port();
    const deck = new Deck([card('a'), card('b')], p);

    deck.decide(Decision.Later);
    await deck.undo();

    expect(deck.current()?.id).toBe('a');
    expect(p.revert).not.toHaveBeenCalled();
  });

  it('refuses to undo what already left the computer', async () => {
    const p = port();
    const deck = new Deck([card('mail', CardKind.Outside)], p);

    deck.decide(Decision.Yes);
    deck.confirm();

    expect(await deck.undo()).toBe(UndoStep.CannotUndo);
    expect(p.revert).not.toHaveBeenCalled();
  });

  it('says so when the revert fails and keeps the decision', async () => {
    const deck = new Deck([card('a')], port({ ok: true }, { ok: false, reason: 'Edited since' }));

    deck.decide(Decision.Yes);

    expect(await deck.undo()).toBe(UndoStep.Failed);
    expect(deck.failureOf('a')).toBe('Edited since');
    expect(deck.canUndo()).toBe(true);
  });

  it('cannot undo a yes that started an agent task', async () => {
    const deck = new Deck([card('o', CardKind.Offer)], port());

    deck.decide(Decision.Yes);

    expect(await deck.undo()).toBe(UndoStep.CannotUndo);
  });

  it('cannot undo a no that threw the work away', async () => {
    const deck = new Deck([card('r', CardKind.AgentWork)], port());

    deck.decide(Decision.No);

    expect(await deck.undo()).toBe(UndoStep.CannotUndo);
    expect(deck.canUndo()).toBe(true);
  });

  it('cannot undo a yes on a problem, which only started a task', async () => {
    const deck = new Deck([card('p', CardKind.Problem)], port());

    deck.decide(Decision.Yes);

    expect(await deck.undo()).toBe(UndoStep.CannotUndo);
  });

  it('has nothing to undo at the start', async () => {
    expect(await new Deck([card('a')], port()).undo()).toBe(UndoStep.Nothing);
  });
});

describe('syncing with a fresh list from the host', () => {
  it('keeps the undo of a decision when the host sends a list without that card', async () => {
    const p = port();
    const deck = new Deck([card('a'), card('b')], p);
    deck.decide(Decision.Yes);
    await deck.idle();

    deck.sync([card('b')]);

    expect(deck.canUndo()).toBe(true);
    expect(await deck.undo()).toBe(UndoStep.Undone);
    expect(deck.current()?.id).toBe('a');
  });

  it('does not bring back a card decided while the host list was still old', () => {
    const deck = new Deck([card('a'), card('b')], port());
    deck.decide(Decision.Yes);

    deck.sync([card('a'), card('b')]);

    expect(deck.current()?.id).toBe('b');
  });

  it('adds cards the host just found and drops the ones it no longer has', () => {
    const deck = new Deck([card('a'), card('b')], port());

    deck.sync([card('b'), card('c')]);

    expect([deck.current()?.id, deck.upNext()[0]?.id]).toEqual(['b', 'c']);
  });
});
