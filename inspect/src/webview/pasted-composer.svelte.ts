import { admitPaste, summaryOf, wantsAttachment, type Pasted, type Summary } from '../pasted-text';

type Held = { pasted: Pasted[] };

type Undo = { items: Pasted[]; put: string | null };

export class PastedComposer {
  refusal = $state<string | null>(null);
  #undo = $state<Undo | null>(null);
  #shift = false;
  readonly #held: Held;

  constructor(held: Held) {
    this.#held = held;
  }

  get items(): Pasted[] {
    return this.#held.pasted;
  }

  get canUndo(): boolean {
    return this.#undo !== null;
  }

  track(event: KeyboardEvent): void {
    this.#shift = event.shiftKey;
  }

  takes(event: ClipboardEvent): boolean {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (this.#shift || event.clipboardData?.files.length || !wantsAttachment(text)) {
      return false;
    }
    event.preventDefault();
    const { held, refusal } = admitPaste(this.items, text);
    this.#held.pasted = held;
    this.refusal = refusal;
    this.#undo = null;

    return true;
  }

  summary(at: number): Summary {
    return summaryOf(this.items[at].text);
  }

  edit(at: number, text: string): void {
    this.#held.pasted = this.items.map((item, i) => (i === at ? { text } : item));
  }

  remove(at: number): void {
    this.#undo = { items: this.items, put: null };
    this.#held.pasted = this.items.filter((_, i) => i !== at);
    this.refusal = null;
  }

  put(at: number): string {
    const text = this.items[at].text;
    this.#undo = { items: this.items, put: text };
    this.#held.pasted = this.items.filter((_, i) => i !== at);

    return text;
  }

  undone(field: string): string {
    const undo = this.#undo;
    if (!undo) {
      return field;
    }
    this.#held.pasted = undo.items;
    this.#undo = null;
    const from = undo.put === null ? -1 : field.lastIndexOf(undo.put);

    return from === -1 ? field : field.slice(0, from).trimEnd() + field.slice(from + undo.put!.length);
  }

  prepend(items: Pasted[]): void {
    this.#held.pasted = [...items, ...this.items];
  }

  clear(): void {
    this.#held.pasted = [];
    this.#undo = null;
    this.refusal = null;
  }
}
