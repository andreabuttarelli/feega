import { describe, expect, it } from 'vitest';
import { PRICE_JUMP, ratesOf, priceBook, type GatewayEntry } from './gateway-prices';

const SOL: GatewayEntry = { id: 'openai/gpt-6.2-sol', pricing: { input: '0.000002', output: '0.00001', input_cache_read: '0.0000001', input_tiers: [{ cost: '0.000002', min: 0, max: 272001 }, { cost: '0.000004', min: 272001 }], output_tiers: [{ cost: '0.00001', min: 0, max: 272001 }, { cost: '0.000015', min: 272001 }], input_cache_read_tiers: [{ cost: '0.0000001', min: 0, max: 272001 }, { cost: '0.0000002', min: 272001 }] } };
const FLASH: GatewayEntry = { id: 'google/gemini-3.8-flash', pricing: { input: '0.00000075', output: '0.00000375', input_cache_read: '0.000000075' } };
const IDS = [SOL.id, FLASH.id];

const catalogue = (entries: GatewayEntry[]) => new Response(JSON.stringify({ data: entries }));

function world(entries: GatewayEntry[] = [SOL, FLASH]) {
  const state = { entries, fail: false, calls: 0, now: 0 };
  const send = (async () => {
    state.calls++;
    if (state.fail) {
      throw new Error('offline');
    }

    return catalogue(state.entries);
  }) as unknown as typeof fetch;
  const book = priceBook({ send, ids: IDS, now: () => state.now });

  return { state, book };
}

describe('reading a gateway price', () => {
  it('turns per token prices into per million, with cache read and the long prompt tier', () => {
    expect(ratesOf(SOL)).toEqual({ input: 2, write5m: 2, write1h: 2, read: 0.1, output: 10, longPromptAbove: 272000, longPrompt: { input: 4, write5m: 4, write1h: 4, read: 0.2, output: 15 } });
  });

  it('charges a cache write like plain input when the gateway lists none', () => {
    expect(ratesOf(FLASH)).toMatchObject({ input: 0.75, write5m: 0.75, write1h: 0.75, read: 0.075, output: 3.75 });
  });

  it('gives no price for a model with no price or a free one', () => {
    expect(ratesOf({ id: 'x/y' })).toBeNull();
    expect(ratesOf({ id: 'x/y', pricing: { input: '0', output: '0.00001' } })).toBeNull();
    expect(ratesOf({ id: 'x/y', pricing: { input: '0.000001' } })).toBeNull();
  });
});

describe('the price book', () => {
  it('prices the curated models, and nothing else', async () => {
    const { book } = world();

    expect((await book.priceOf(SOL.id))?.output).toBe(10);
    expect(await book.priceOf('openai/gpt-5')).toBeUndefined();
  });

  it('asks the catalogue once per period', async () => {
    const { book, state } = world();
    await book.priceOf(SOL.id);
    await book.priceOf(FLASH.id);
    expect(state.calls).toBe(1);

    state.now += 3_600_000;
    await book.priceOf(SOL.id);
    expect(state.calls).toBe(2);
  });

  it('keeps the last good price when the catalogue cannot be read', async () => {
    const { book, state } = world();
    await book.priceOf(SOL.id);
    state.now += 3_600_000;
    state.fail = true;

    expect((await book.priceOf(SOL.id))?.input).toBe(2);
  });

  it('sells nothing when it has never read the catalogue', async () => {
    const { book, state } = world();
    state.fail = true;

    expect(await book.priceOf(SOL.id)).toBeUndefined();
  });

  it('stops selling a model whose price moved by more than the jump, and keeps selling the others', async () => {
    const { book, state } = world();
    await book.priceOf(SOL.id);
    state.now += 3_600_000;
    state.entries = [{ ...SOL, pricing: { ...SOL.pricing!, output: String(0.00001 * (PRICE_JUMP + 0.5)) } }, FLASH];

    expect(await book.priceOf(SOL.id)).toBeUndefined();
    expect((await book.priceOf(FLASH.id))?.input).toBe(0.75);
  });

  it('stops selling a model that lost its price', async () => {
    const { book, state } = world();
    await book.priceOf(SOL.id);
    state.now += 3_600_000;
    state.entries = [{ id: SOL.id }, FLASH];

    expect(await book.priceOf(SOL.id)).toBeUndefined();
  });

  it('follows a change inside the jump', async () => {
    const { book, state } = world();
    await book.priceOf(SOL.id);
    state.now += 3_600_000;
    state.entries = [{ ...SOL, pricing: { ...SOL.pricing!, output: '0.000012' } }, FLASH];

    expect((await book.priceOf(SOL.id))?.output).toBe(12);
  });
});

describe('a free model', () => {
  const GIFT: GatewayEntry = { id: 'recursive/flint', pricing: { input: '0', output: '0' } };

  function gifted(entry: GatewayEntry) {
    return priceBook({ send: (async () => catalogue([entry])) as unknown as typeof fetch, ids: [GIFT.id], free: [GIFT.id], now: () => 0 });
  }

  it('is sold for nothing', async () => {
    expect(await gifted(GIFT).priceOf(GIFT.id)).toMatchObject({ input: 0, output: 0, read: 0 });
  });

  it('is no longer sold once it has a price, or leaves the catalogue', async () => {
    expect(await gifted({ ...GIFT, pricing: { input: '0.000001', output: '0.000002' } }).priceOf(GIFT.id)).toBeUndefined();
    expect(await gifted({ id: 'other/model' }).priceOf(GIFT.id)).toBeUndefined();
  });
});

describe('a model served by many hosts', () => {
  const OPEN: GatewayEntry = { id: 'deepseek/open', pricing: { input: '0.00000025', output: '0.000001', input_cache_read: '0.000000005' } };
  const host = (provider_name: string, prompt: string, completion: string) => ({ provider_name, pricing: { prompt, completion, input_cache_read: '0.000000005' } });

  function hosted(endpoints: object[] | null) {
    const state = { endpoints };
    const send = (async (url: string) => {
      if (!url.endsWith('/endpoints')) {
        return catalogue([OPEN]);
      }

      return state.endpoints ? new Response(JSON.stringify({ data: { endpoints: state.endpoints } })) : new Response('', { status: 500 });
    }) as unknown as typeof fetch;

    return priceBook({ send, ids: [OPEN.id], hosts: { [OPEN.id]: ['baseten', 'modal'] }, now: () => 0 });
  }

  it('never bills below the dearest allowed host', async () => {
    const book = hosted([host('baseten', '0.0000003', '0.000001'), host('modal', '0.0000002', '0.000002'), host('elsewhere', '0.000009', '0.000009')]);

    expect(await book.priceOf(OPEN.id)).toMatchObject({ input: 0.3, output: 2, read: 0.005 });
  });

  it('keeps the catalogue price when the hosts are cheaper', async () => {
    const book = hosted([host('baseten', '0.0000001', '0.0000002')]);

    expect(await book.priceOf(OPEN.id)).toMatchObject({ input: 0.25, output: 1 });
  });

  it('does not sell a model whose hosts cannot be priced', async () => {
    expect(await hosted(null).priceOf(OPEN.id)).toBeUndefined();
    expect(await hosted([host('elsewhere', '0.000001', '0.000001')]).priceOf(OPEN.id)).toBeUndefined();
  });
});
