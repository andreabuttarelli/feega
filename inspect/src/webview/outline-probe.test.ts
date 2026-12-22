import { describe, expect, it } from 'vitest';
import { OutlineKind, type OutlineItem } from './content-outline';
import { outlineProbes, probeOutline } from './outline-probe';

const item = (line: number, seen?: OutlineItem['seen']): OutlineItem => ({ source: { file: 'a.svelte', line, col: 1 }, tag: 'p', label: 'p', kind: OutlineKind.Text, depth: 0, ...(seen && { seen }) });
const hidden = { display: 'none', visibility: 'visible', width: 0, height: 0, ariaHidden: false, text: '' };

describe('probeOutline', () => {
  it('probes every item of a long page, not only the first 80', async () => {
    const items = Array.from({ length: 250 }, (_, i) => item(i + 1));
    const got: number[] = [];

    await probeOutline(items, async (one) => one.source.line, (found) => got.push(...found.map(([, line]) => line)), () => true);

    expect(got.sort((a, b) => a - b)).toEqual(items.map((one) => one.source.line));
  });

  it('skips the items the page does not show', async () => {
    const asked: number[] = [];

    await probeOutline([item(1), item(2, hidden)], async (one) => (asked.push(one.source.line), 0), () => undefined, () => true);

    expect(asked).toEqual([1]);
  });

  it('stops when the outline it was reading is gone', async () => {
    const items = Array.from({ length: 100 }, (_, i) => item(i + 1));
    let live = true;
    let taken = 0;

    await probeOutline(items, async () => 0, (found) => ((taken += found.length), (live = false)), () => live);

    expect(taken).toBeLessThan(items.length);
  });
});

describe('outlineProbes', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const probing = () => {
    const asked: number[] = [];
    const taken: number[] = [];
    const run = outlineProbes({ ask: async (one) => (asked.push(one.source.line), one.source.line), take: (found) => taken.push(found.length) });

    return { asked, taken, run };
  };

  it('hands the answers over in one go per batch, not one by one', async () => {
    const { taken, run } = probing();

    run([item(1), item(2), item(3)], ['v1']);
    await settle();

    expect(taken).toEqual([3]);
  });

  it('asks nothing again when the page moves but the project does not', async () => {
    const { asked, run } = probing();
    run([item(1), item(2)], ['v1']);
    await settle();

    run([item(1), item(2)], ['v1']);
    run([item(1), item(2), item(3)], ['v1']);
    await settle();

    expect(asked).toEqual([1, 2, 3]);
  });

  it('asks everything again when the project changed', async () => {
    const { asked, run } = probing();
    run([item(1)], ['v1']);
    await settle();

    run([item(1)], ['v2']);
    await settle();

    expect(asked).toEqual([1, 1]);
  });

  it('does not trust an answer that was on its way when the project changed', async () => {
    const replies: (() => void)[] = [];
    const taken: number[] = [];
    const run = outlineProbes({ ask: () => new Promise<number>((resolve) => replies.push(() => resolve(replies.length))), take: (found) => taken.push(found.length) });

    run([item(1)], ['v1'])();
    run([item(1)], ['v2'])();
    replies[0]();
    await settle();
    run([item(1)], ['v2']);

    expect({ asked: replies.length, taken }).toEqual({ asked: 3, taken: [] });
  });
});
