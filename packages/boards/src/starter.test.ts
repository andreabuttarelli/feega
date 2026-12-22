import { describe, expect, it } from 'vitest';
import { sizeOfFrameSource } from './frame';
import { FrameFlavor, mismatchOf } from './frame-flavor';
import { ItemKind } from './model';
import { MOST_COLOURS, starterItems, type StarterPick } from './starter';

const LONG = 'A very long name that nobody would ever give to a colour but somebody will one day';

const pick = (change: Partial<StarterPick> = {}): StarterPick => ({
  colours: [{ name: 'Brand', value: '#d9480f' }, { name: 'Ink', value: '#1c1917' }, { name: 'Paper', value: '#faf7f2' }],
  font: 'Georgia, serif',
  components: [{ file: 'src/Button.jsx', export: 'default', name: 'Button', props: { label: 'Buy' } }],
  card: { headline: 'Things for the kitchen', line: 'Plain, sturdy, made to last.', action: 'See the shop', background: '#faf7f2', text: '#1c1917', accent: '#d9480f' },
  ...change
});

const overlaps = (items: ReturnType<typeof starterItems>) => items.some((a, i) => items.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));

describe('the first board', () => {
  it.each(Object.values(FrameFlavor))('writes frames that %s accepts, at the size of their item', (flavor) => {
    const frames = starterItems(pick(), flavor).filter(({ kind }) => kind === ItemKind.Frame);

    expect(frames).toHaveLength(4);
    frames.forEach((frame) => {
      expect(mismatchOf(flavor, frame.content)).toBeNull();
      expect(sizeOfFrameSource(frame.content)).toEqual({ w: frame.w, h: frame.h });
    });
  });

  it('never overlaps and lines up on one width, whatever comes in', () => {
    const many = pick({ colours: Array.from({ length: 30 }, () => ({ name: LONG, value: LONG })), components: Array.from({ length: 9 }, (_, n) => ({ file: `src/C${n}.jsx`, export: '', name: LONG, props: {} })) });
    const items = starterItems(many, FrameFlavor.React);
    const right = Math.max(...items.map(({ x, w }) => x + w));

    expect(overlaps(items)).toBe(false);
    expect(items.filter(({ x, w }) => x + w === right).length).toBeGreaterThanOrEqual(3);
    expect(items[0].content.split(LONG).length - 1).toBeLessThanOrEqual(MOST_COLOURS * 3);
  });

  it.each([1, 2, 3])('fills the row with %i components', (count) => {
    const tiles = starterItems(pick({ components: Array.from({ length: count }, () => pick().components[0]) }), FrameFlavor.React).slice(3);

    expect(tiles).toHaveLength(count);
    expect(tiles.at(-1)!.x + tiles.at(-1)!.w).toBeGreaterThanOrEqual(1279);
  });

  it('shows each colour as a swatch and keeps code out of the page', () => {
    const items = starterItems(pick({ colours: [{ name: '{alert(1)}', value: 'red;}</style><script>' }, { name: 'Brand', value: '#d9480f' }] }), FrameFlavor.Svelte);

    expect(items[0].content).toContain('background: #d9480f');
    expect(items[0].content).not.toContain('<script>');
    expect(items[0].content).not.toContain('background: red;}');
  });

  it('keeps the card readable when the picked colours are too close', () => {
    const card = starterItems(pick({ card: { ...pick().card, background: '#ffffff', text: '#eeeeee' } }), FrameFlavor.Svelte).find(({ name }) => name === 'Announcement')!;

    expect(card.content).toContain('color: #111111');
  });

  it('puts white words on an orange button', () => {
    const card = starterItems(pick({ card: { ...pick().card, accent: '#ff5100' } }), FrameFlavor.Svelte).find(({ name }) => name === 'Announcement')!;

    expect(card.content).toContain('background: #ff5100; color: #ffffff');
  });

  it('writes line heights React reads as pixels, not as multiples', () => {
    expect(starterItems(pick(), FrameFlavor.React)[0].content).toContain('lineHeight: "20px"');
  });

  it('puts the real components of the app on the board', () => {
    const tile = starterItems(pick(), FrameFlavor.React).find(({ name }) => name === 'Button')!;

    expect(tile.content).toContain('from "../../../src/Button"');
    expect(tile.content).toContain('{"label":"Buy"}');
  });
});
