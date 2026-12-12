export enum Buy {
  Yes = 'yes',
  Maybe = 'maybe',
  No = 'no'
}

export enum Price {
  Cheap = 'cheap',
  Fair = 'fair',
  Expensive = 'expensive'
}

export type Rating = 1 | 2 | 3 | 4 | 5;

export type Verdict = {
  wouldBuy: Buy;
  wouldSignUp: boolean;
  needFit: Rating;
  price: { reaction: Price; reason: string } | null;
  trust: Rating;
  topObjection: string;
  changeMyMind: string;
  quote: string;
  nps: number;
};

export type Aggregate = { buy: Record<Buy, number>; needFit: number | null; nps: number | null; objection: string | null; count: number };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const oneOf = <T extends string>(values: Record<string, T>, value: unknown): T | null => (Object.values(values).find((one) => one === value) as T | undefined) ?? null;
const rating = (value: unknown): Rating | null => (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5 ? (value as Rating) : null);

function priceOf(raw: unknown): Verdict['price'] | undefined {
  if (raw === undefined || raw === null) {
    return null;
  }
  const reaction = isObject(raw) ? oneOf(Price, raw.reaction) : null;

  return reaction && isObject(raw) && isText(raw.reason) ? { reaction, reason: raw.reason } : undefined;
}

const NO_OBJECTION = /^(none|no objections?|nothing|n\/a|na)(\s+(really|in particular|major|significant))?\s*([,.:;!\u2013\u2014-].*)?$/i;

export const hasObjection = (text: string): boolean => text.trim() !== '' && !NO_OBJECTION.test(text.trim());

export function parseVerdict(raw: unknown): Verdict | null {
  if (!isObject(raw)) {
    return null;
  }
  const wouldBuy = oneOf(Buy, raw.would_buy);
  const signUp = raw.would_sign_up === 'yes' || raw.would_sign_up === true ? true : raw.would_sign_up === 'no' || raw.would_sign_up === false ? false : null;
  const needFit = rating(raw.need_fit);
  const trust = rating(raw.trust);
  const price = priceOf(raw.price_reaction);
  const nps = raw.nps;
  if (!wouldBuy || signUp === null || !needFit || !trust || price === undefined || !isText(raw.top_objection) || !isText(raw.what_would_change_my_mind) || !isText(raw.quote) || typeof nps !== 'number' || !Number.isInteger(nps) || nps < 0 || nps > 10) {
    return null;
  }

  return { wouldBuy, wouldSignUp: signUp, needFit, price, trust, topObjection: raw.top_objection, changeMyMind: raw.what_would_change_my_mind, quote: raw.quote, nps };
}

const mean = (values: number[]) => (values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10);

export function aggregateOf(verdicts: Verdict[]): Aggregate {
  const objections = new Map<string, number>();
  verdicts.filter((v) => hasObjection(v.topObjection)).forEach((v) => objections.set(v.topObjection, (objections.get(v.topObjection) ?? 0) + 1));
  const top = [...objections].sort((a, b) => b[1] - a[1])[0];

  return {
    buy: { [Buy.Yes]: verdicts.filter((v) => v.wouldBuy === Buy.Yes).length, [Buy.Maybe]: verdicts.filter((v) => v.wouldBuy === Buy.Maybe).length, [Buy.No]: verdicts.filter((v) => v.wouldBuy === Buy.No).length },
    needFit: mean(verdicts.map((v) => v.needFit)),
    nps: mean(verdicts.map((v) => v.nps)),
    objection: top ? top[0] : null,
    count: verdicts.length
  };
}
