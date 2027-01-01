import type { Book, BookStore, Pending } from './book';
import { Verdict, verdictOf } from './reply';
import { COPY, listed, startOf, type Offer, type Runners } from './starters';
import { budgetNote, estimateTokens, tokensText } from './tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const COOLDOWN_MS = 7 * DAY_MS;
const DECLINED_MS = 30 * DAY_MS;
const LATER_MS = DAY_MS;
const OFFER_TTL_MS = DAY_MS;
const KEPT_PENDING = 20;

const NOTED_NO = 'Okay, I will leave it.';
const NOTED_LATER = 'Okay, later.';

const asyncFilter = async <T>(items: T[], keep: (item: T) => Promise<boolean>): Promise<T[]> => (await Promise.all(items.map(keep))).flatMap((kept, at) => (kept ? [items[at]] : []));

export enum Proposed {
  Asked = 'asked',
  Skipped = 'skipped'
}

export enum HeardKind {
  Pass = 'pass',
  Brief = 'brief',
  Settled = 'settled'
}

export type Heard = { kind: HeardKind.Pass } | { kind: HeardKind.Brief; brief: string } | { kind: HeardKind.Settled; ack: string; done: Promise<void> };

export type AskDeps = {
  book: BookStore;
  history: (agent: string) => Promise<number[]>;
  remaining: () => Promise<number | null>;
  say?: (agent: string, text: string) => Promise<boolean | string>;
  notify?: (agent: string, text: string) => Promise<void>;
  run: Runners;
  mayStart?: (agent: string) => Promise<boolean>;
  quiet?: () => boolean;
  now: () => number;
  newId: () => string;
};

const untilKey = (agent: string, key: string): string => `${agent}\n${key}`;

const live = (one: Pending, now: number): boolean => one.open && now - one.askedAt < OFFER_TTL_MS;

const briefOf = (offer: Pending): string =>
  [
    `Earlier you offered the user some fixes: ${listed(offer.findings)}. They have not approved it. The message below is a new request: do that and nothing from the offer.`,
    `Only if the message clearly names parts of the offer, do those parts, within about ${tokensText(offer.tokens)}. If it turns the offer down or puts it off, do nothing and say so in one line. Never ask about the same findings again.`
  ].join('\n\n');

const WAIT: Record<Verdict, number> = {
  [Verdict.Yes]: COOLDOWN_MS,
  [Verdict.No]: DECLINED_MS,
  [Verdict.Later]: LATER_MS,
  [Verdict.Other]: COOLDOWN_MS
};

export function askFirst(deps: AskDeps) {
  const mayStart = async (agent: string): Promise<boolean> => !deps.mayStart || (await deps.mayStart(agent));
  let line: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const next = line.then(job, job);
    line = next.catch(() => undefined);

    return next;
  };

  async function delivering(): Promise<void> {
    if (!deps.say || deps.quiet?.()) {
      return;
    }
    const book = await deps.book.load();
    const waiting = await asyncFilter(book.pending.filter((one) => one.open && !one.delivered), (one) => mayStart(one.agent));
    for (const one of waiting) {
      const told = await deps.say(one.agent, one.text);
      if (told) {
        if (typeof told === 'string') {
          one.chat = told;
        }
        one.delivered = true;
        one.askedAt = deps.now();
        void deps.notify?.(one.agent, one.text).catch(() => undefined);
      }
    }
    if (waiting.length > 0) {
      await deps.book.save(book);
    }
  }

  async function proposing(offer: Offer): Promise<Proposed> {
    if (!(await mayStart(offer.agent))) {
      return Proposed.Skipped;
    }
    const book = await deps.book.load();
    const now = deps.now();
    if (book.pending.some((one) => one.agent === offer.agent && live(one, now))) {
      return Proposed.Skipped;
    }
    const fresh = offer.findings.filter((one) => (book.until[untilKey(offer.agent, one.key)] ?? 0) <= now);
    if (fresh.length === 0) {
      return Proposed.Skipped;
    }

    const copy = COPY[offer.starter];
    const tokens = estimateTokens(await deps.history(offer.agent), copy.fallback);
    const text = `${copy.say(fresh)} ${copy.ask(fresh)} About ${tokensText(tokens)}.${budgetNote(tokens, await deps.remaining())}`;
    const until = { ...book.until, ...Object.fromEntries(fresh.map((one) => [untilKey(offer.agent, one.key), now + COOLDOWN_MS])) };
    const entry = { ...offer, findings: fresh, id: deps.newId(), text, tokens, askedAt: now, delivered: false, open: true };
    await deps.book.save({ until, pending: [...book.pending, entry].slice(-KEPT_PENDING) });
    await delivering();

    return Proposed.Asked;
  }

  async function listening(agent: string, text: string, after?: string | null): Promise<Heard> {
    const book = await deps.book.load();
    const now = deps.now();
    const offer = book.pending.findLast((one) => one.agent === agent && one.delivered && live(one, now));
    if (!offer || (after !== undefined && after !== offer.text)) {
      return { kind: HeardKind.Pass };
    }

    const verdict = verdictOf(text);
    const until = { ...book.until, ...Object.fromEntries(offer.findings.map((one) => [untilKey(agent, one.key), now + WAIT[verdict]])) };
    const closed: Book = { until, pending: book.pending.map((one) => (one === offer ? { ...one, open: false } : one)) };
    await deps.book.save(closed);

    switch (verdict) {
      case Verdict.Yes: {
        const start = startOf(offer, tokensText(offer.tokens), deps.run);

        return { kind: HeardKind.Settled, ack: start.ack, done: start.run().catch(() => undefined) };
      }
      case Verdict.No:
        return { kind: HeardKind.Settled, ack: NOTED_NO, done: Promise.resolve() };
      case Verdict.Later:
        return { kind: HeardKind.Settled, ack: NOTED_LATER, done: Promise.resolve() };
      case Verdict.Other:
        return { kind: HeardKind.Brief, brief: briefOf(offer) };
    }
  }

  return { propose: (offer: Offer) => inTurn(() => proposing(offer)), heard: (agent: string, text: string, after?: string | null) => inTurn(() => listening(agent, text, after)), deliver: () => inTurn(delivering) };
}

export type AskFirst = ReturnType<typeof askFirst>;
