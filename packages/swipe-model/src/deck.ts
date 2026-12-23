import type { DeckCard } from './card';
import { Decision, KIND_RULES, Risk } from './kind-rules';

export type Outcome = { ok: true } | { ok: false; reason: string };

export type Settled = Decision.Yes | Decision.No;

export type DeckPort = {
  run: (card: DeckCard, decision: Settled) => Promise<Outcome>;
  revert: (card: DeckCard, decision: Settled) => Promise<Outcome>;
  change: (card: DeckCard) => void;
};

export enum Step {
  Moved = 'moved',
  NeedsConfirm = 'needs-confirm',
  OpenedChat = 'opened-chat',
  Nothing = 'nothing'
}

export enum UndoStep {
  Undone = 'undone',
  CannotUndo = 'cannot-undo',
  Failed = 'failed',
  Nothing = 'nothing'
}

type Entry = { card: DeckCard; decision: Decision; work: Promise<void> };

const DONE: Promise<void> = Promise.resolve();

export class Deck {
  private cards: DeckCard[];
  private history: Entry[] = [];
  private asking: string | null = null;
  private failures = new Map<string, string>();
  private decidedCount = 0;
  private total: number;
  private readonly port: DeckPort;

  constructor(cards: DeckCard[], port: DeckPort) {
    this.cards = [...cards];
    this.total = cards.length;
    this.port = port;
  }

  current(): DeckCard | null {
    return this.cards[0] ?? null;
  }

  upNext(): DeckCard[] {
    return this.cards.slice(1);
  }

  progress(): { done: number; total: number } {
    return { done: this.decidedCount, total: this.total };
  }

  confirming(): boolean {
    return this.asking !== null && this.asking === this.current()?.id;
  }

  failureOf(id: string): string | null {
    return this.failures.get(id) ?? null;
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  async idle(): Promise<void> {
    await Promise.all(this.history.map((entry) => entry.work));
  }

  sync(fresh: DeckCard[]): void {
    const decided = new Set(this.history.filter((entry) => entry.decision !== Decision.Later).map((entry) => entry.card.id));
    const pending = fresh.filter((card) => !decided.has(card.id));
    const held = new Map(pending.map((card) => [card.id, card]));
    const kept = this.cards.filter((card) => held.has(card.id)).map((card) => held.get(card.id) as DeckCard);
    const keptIds = new Set(kept.map((card) => card.id));

    this.cards = [...kept, ...pending.filter((card) => !keptIds.has(card.id))];
    this.total = this.decidedCount + this.cards.length;
  }

  replace(id: string, card: DeckCard): void {
    this.cards = this.cards.map((held) => (held.id === id ? card : held));
  }

  decide(decision: Decision): Step {
    const card = this.current();
    if (!card) {
      return Step.Nothing;
    }
    if (decision !== Decision.Yes) {
      this.asking = null;
    }
    if (decision === Decision.Change) {
      this.port.change(card);

      return Step.OpenedChat;
    }
    if (decision === Decision.Yes && KIND_RULES[card.kind].risk !== Risk.Safe) {
      this.asking = card.id;

      return Step.NeedsConfirm;
    }

    this.send(card, decision);

    return Step.Moved;
  }

  confirm(): Step {
    const card = this.current();
    if (!card || !this.confirming()) {
      return Step.Nothing;
    }

    this.send(card, Decision.Yes);

    return Step.Moved;
  }

  cancel(): void {
    this.asking = null;
  }

  async undo(): Promise<UndoStep> {
    const entry = this.history[this.history.length - 1];
    if (!entry) {
      return UndoStep.Nothing;
    }
    if (!this.undoable(entry)) {
      return UndoStep.CannotUndo;
    }

    await entry.work;
    this.history.pop();
    if (entry.decision === Decision.Later) {
      this.cards = [entry.card, ...this.cards.filter((held) => held.id !== entry.card.id)];

      return UndoStep.Undone;
    }

    const out = await this.port.revert(entry.card, entry.decision as Settled);
    if (!out.ok) {
      this.history.push({ ...entry, work: DONE });
      this.failures.set(entry.card.id, out.reason);

      return UndoStep.Failed;
    }

    this.decidedCount -= 1;
    this.cards = [entry.card, ...this.cards];

    return UndoStep.Undone;
  }

  private undoable(entry: Entry): boolean {
    const rule = KIND_RULES[entry.card.kind];
    if (entry.decision === Decision.Later) {
      return true;
    }

    return entry.decision === Decision.Yes ? rule.yesUndoable : rule.noUndoable;
  }

  private send(card: DeckCard, decision: Decision): void {
    this.asking = null;
    this.failures.delete(card.id);
    this.cards = this.cards.filter((held) => held.id !== card.id);

    if (decision === Decision.Later) {
      this.cards.length > 0 && this.cards.push(card);
      this.history.push({ card, decision, work: DONE });

      return;
    }

    this.decidedCount += 1;
    const entry: Entry = { card, decision, work: DONE };
    entry.work = this.run(entry, decision as Settled);
    this.history.push(entry);
  }

  private async run(entry: Entry, decision: Settled): Promise<void> {
    const out = await this.port.run(entry.card, decision);
    if (out.ok) {
      return;
    }

    this.history = this.history.filter((held) => held !== entry);
    this.decidedCount -= 1;
    this.failures.set(entry.card.id, out.reason);
    this.cards = [entry.card, ...this.cards];
  }
}
