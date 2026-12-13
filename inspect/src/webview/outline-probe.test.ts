import { describe, expect, it } from 'vitest';
import { OutlineKind, type OutlineItem } from './content-outline';
import { probeOutline } from './outline-probe';

const item = (line: number, seen?: OutlineItem['seen']): OutlineItem => ({ source: { file: 'a.svelte', line, col: 1 }, tag: 'p', label: 'p', kind: OutlineKind.Text, depth: 0, ...(seen && { seen }) });
const hidden = { display: 'none', visibility: 'visible', width: 0, height: 0, ariaHidden: false, text: '' };

describe('probeOutline', () => {
  it('probes every item of a long page, not only the first 80', async () => {
    const items = Array.from({ length: 250 }, (_, i) => item(i + 1));
    const got: number[] = [];

    await probeOutline(items, async (one) => one.source.line, (one, line) => got.push(line), () => true);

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

    await probeOutline(items, async () => 0, () => ((taken += 1), (live = false)), () => live);

    expect(taken).toBeLessThan(items.length);
  });
});
