export const PRODUCT_TAG = 'feega-sandbox';
export const JOURNEY_TAG = 'feega-journey';
export const PRODUCT_PREFIX = 'fs-';
export const JOURNEY_PREFIX = 'fj-';
export const JOURNEY_ENV: Record<string, string> = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

type Direction = { fromPrefix: string; toPrefix: string; fromTag: string; toTag: string };

const IN: Direction = { fromPrefix: PRODUCT_PREFIX, toPrefix: JOURNEY_PREFIX, fromTag: PRODUCT_TAG, toTag: JOURNEY_TAG };
const OUT: Direction = { fromPrefix: JOURNEY_PREFIX, toPrefix: PRODUCT_PREFIX, fromTag: JOURNEY_TAG, toTag: PRODUCT_TAG };

const isObject = (value: Json): value is { [key: string]: Json } => value !== null && typeof value === 'object' && !Array.isArray(value);

const renamed = (value: string, { fromPrefix, toPrefix }: Direction): string => (value.startsWith(fromPrefix) ? `${toPrefix}${value.slice(fromPrefix.length)}` : value);

function entryOf(key: string, value: Json, direction: Direction): [string, Json] {
  if (key === 'name' && typeof value === 'string') {
    return [key, renamed(value, direction)];
  }
  if (key === 'metadata' && isObject(value) && value.app === direction.fromTag) {
    return [key, through({ ...value, app: direction.toTag }, direction)];
  }

  return [key, through(value, direction)];
}

function through(value: Json, direction: Direction): Json {
  if (Array.isArray(value)) {
    return value.map((item) => through(item, direction));
  }

  return isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => entryOf(key, item, direction))) : value;
}

export const towardsAgent37 = (body: Json): Json => through(body, IN);

export const fromAgent37 = (body: Json): Json => through(body, OUT);

export const idempotencyOf = (key: string): string => renamed(key, IN);

export type Listed = { metadata?: Record<string, string> | null };

export const isJourneyBox = (box: Listed): boolean => box.metadata?.app === JOURNEY_TAG;
