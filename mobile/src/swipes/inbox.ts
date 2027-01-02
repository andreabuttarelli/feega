import { Decision, KIND_RULES, Risk, Step, UndoStep, type DeckCard, type DeckPort, type Settled } from '../../../packages/swipe-model/src';
import { matchesFocus } from '../notify/push-link';

type Entry = { card: DeckCard; decision: Decision; at: number; work: Promise<void> };

const DONE: Promise<void> = Promise.resolve();

export class Inbox {
  private cards: DeckCard[];
  private history: Entry[] = [];
  private asking: string | null = null;
  private deferred: string[] = [];
  private readonly port: DeckPort;

  constructor(cards: DeckCard[], port: DeckPort, later: string[] = []) {
    this.cards = [];
    this.port = port;
    this.sync(cards, later);
  }

  items(): DeckCard[] {
    return [...this.cards];
  }

  waiting(): number {
    return this.cards.length - this.deferred.length;
  }

  later(): string[] {
    return [...this.deferred];
  }

  find(id: string): DeckCard | undefined {
    const at = this.indexOf(id);

    return at < 0 ? undefined : this.cards[at];
  }

  confirmingId(): string | null {
    if (!this.asking) {
      return null;
    }

    return this.cards.some((card) => card.id === this.asking) ? this.asking : null;
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  sync(fresh: DeckCard[], deferred: string[] = this.deferred): void {
    const byId = new Map(fresh.map((card) => [card.id, card]));
    this.deferred = [...this.deferred.filter((id) => deferred.includes(id)), ...deferred.filter((id) => !this.deferred.includes(id))].filter((id) => byId.has(id));
    const later = new Set(this.deferred);
    this.cards = [
      ...fresh.filter((card) => !later.has(card.id)),
      ...this.deferred.map((id) => byId.get(id) as DeckCard)
    ];

    if (this.asking && !byId.has(this.asking)) {
      this.asking = null;
    }
  }

  decide(id: string, decision: Decision): Step {
    const at = this.indexOf(id);
    if (at < 0) {
      return Step.Nothing;
    }

    const card = this.cards[at];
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

    this.send(card, at, decision);

    return Step.Moved;
  }

  confirm(id: string): Step {
    const at = this.indexOf(id);
    if (at < 0 || this.asking !== this.cards[at].id) {
      return Step.Nothing;
    }

    this.send(this.cards[at], at, Decision.Yes);

    return Step.Moved;
  }

  cancel(): void {
    this.asking = null;
  }

  remove(id: string): DeckCard | null {
    const at = this.indexOf(id);
    if (at < 0) {
      return null;
    }

    const [card] = this.cards.splice(at, 1);
    this.deferred = this.deferred.filter((kept) => kept !== card.id);
    if (this.asking === card.id) {
      this.asking = null;
    }

    return card;
  }

  async undo(): Promise<UndoStep> {
    const entry = this.history[this.history.length - 1];
    if (!entry) {
      return UndoStep.Nothing;
    }

    await entry.work;
    this.history.pop();
    if (entry.decision === Decision.Later) {
      this.deferred = this.deferred.filter((id) => id !== entry.card.id);
      this.cards = this.cards.filter((held) => held.id !== entry.card.id);
      this.insert(entry.card, entry.at);

      return UndoStep.Undone;
    }

    const out = await this.port.revert(entry.card, entry.decision as Settled);
    if (!out.ok) {
      this.history.push({ ...entry, work: DONE });

      return UndoStep.Failed;
    }

    this.insert(entry.card, entry.at);

    return UndoStep.Undone;
  }

  private indexOf(id: string): number {
    return this.cards.findIndex((card) => card.id === id || matchesFocus(card.members, id));
  }

  private insert(card: DeckCard, at: number): void {
    const index = Math.max(0, Math.min(at, this.cards.length));
    this.cards.splice(index, 0, card);
  }

  private send(card: DeckCard, at: number, decision: Decision): void {
    this.asking = null;
    this.cards = this.cards.filter((held) => held.id !== card.id);
    this.deferred = this.deferred.filter((id) => id !== card.id);

    if (decision === Decision.Later) {
      this.cards.push(card);
      this.deferred.push(card.id);
      this.history.push({ card, decision, at, work: DONE });

      return;
    }

    const entry: Entry = { card, decision, at, work: DONE };
    entry.work = this.run(entry, decision as Settled);
    this.history.push(entry);
  }

  private async run(entry: Entry, decision: Settled): Promise<void> {
    const out = await this.port.run(entry.card, decision);
    if (out.ok) {
      return;
    }

    this.history = this.history.filter((held) => held !== entry);
    this.insert(entry.card, entry.at);
  }
}
