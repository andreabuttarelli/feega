import { describe, expect, it } from 'vitest';
import { sizeOfFrameSource } from './frame';
import { FrameFlavor, mismatchOf } from './frame-flavor';
import { ItemKind } from './model';
import { MOST_COLOURS, starterItems, starterPictures, type StarterPick } from './starter';
import { Look, Mood, placedPosts, titleSize } from './starter-posts';

const LONG = 'A very long name that nobody would ever give to a colour but somebody will one day';

const pick = (change: Partial<StarterPick> = {}): StarterPick => ({
  colours: [{ name: 'Brand', value: '#d9480f' }, { name: 'Ink', value: '#1c1917' }, { name: 'Paper', value: '#faf7f2' }],
  font: 'Georgia, serif',
  name: 'Little Shop',
  mood: Mood.Light,
  accent: '#d9480f',
  posts: [{ title: 'Things for the kitchen' }, { title: 'Made to last' }, { title: 'See the shop' }, { title: 'Plain, sturdy, made to last' }],
  components: [{ file: 'src/Button.jsx', export: 'default', name: 'Button', props: { label: 'Buy' } }],
  ...change
});

const overlaps = (items: ReturnType<typeof starterItems>) => items.some((a, i) => items.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));

describe('the first board', () => {
  it.each(Object.values(FrameFlavor))('writes frames that %s accepts, at the size of their item', (flavor) => {
    const frames = starterItems(pick(), flavor).filter(({ kind }) => kind === ItemKind.Frame);

    expect(frames).toHaveLength(7);
    frames.forEach((frame) => {
      expect(mismatchOf(flavor, frame.content)).toBeNull();
      expect(sizeOfFrameSource(frame.content)).toEqual({ w: frame.w, h: frame.h });
    });
  });

  it('never overlaps and lines up on one width, whatever comes in', () => {
    const many = pick({ colours: Array.from({ length: 30 }, () => ({ name: LONG, value: LONG })), components: Array.from({ length: 9 }, (_, n) => ({ file: `src/C${n}.jsx`, export: '', name: LONG, props: {} })) });
    const items = starterItems({ ...many, name: LONG, posts: many.posts.map(() => ({ title: LONG })) }, FrameFlavor.React);
    const right = Math.max(...items.map(({ x, w }) => x + w));

    expect(overlaps(items)).toBe(false);
    expect(right).toBe(1800);
    expect(items.find(({ name }) => name === 'Colours')!.content.split(LONG).length - 1).toBeLessThanOrEqual(MOST_COLOURS * 3);
  });

  it.each([0, 1])('fills the row with %i components', (count) => {
    const tiles = starterItems(pick({ components: Array.from({ length: count }, () => pick().components[0]) }), FrameFlavor.React).slice(4);

    expect(tiles).toHaveLength(2 + count);
    expect(tiles.at(-1)!.x + tiles.at(-1)!.w).toBeGreaterThanOrEqual(1797);
  });

  it('shows each colour as a swatch and keeps code out of the page', () => {
    const items = starterItems(pick({ colours: [{ name: '{alert(1)}', value: 'red;}</style><script>' }, { name: 'Brand', value: '#d9480f' }] }), FrameFlavor.Svelte);

    const { content } = items.find(({ name }) => name === 'Colours')!;

    expect(content).toContain('background: #d9480f');
    expect(content).not.toContain('<script>');
    expect(content).not.toContain('background: red;}');
  });

  it.each(Object.values(Mood))('never puts two alike posts side by side in a %s project', (mood) => {
    const posts = placedPosts(pick().posts, mood, '#d9480f', []);
    const grounds = posts.slice(0, 3).map(({ colours }) => colours[0]);

    expect(new Set(posts.map(({ look }) => look)).size).toBe(4);
    expect(new Set(grounds).size).toBe(3);
  });

  it('keeps the pictures asked for only when they sit well together', () => {
    const asked = (looks: Look[]) => placedPosts(pick().posts.slice(0, 3).map((post, at) => ({ ...post, look: looks[at] })), Mood.Dark, '#d9480f', []).map(({ look }) => look);

    expect(asked([Look.Sun, Look.Mosaic, Look.Bloom])).toEqual([Look.Sun, Look.Mosaic, Look.Bloom]);
    expect(asked([Look.Orb, Look.Sun, Look.Wave])).toEqual([Look.Orb, Look.Bloom, Look.Ribbon]);
  });

  it('makes a long title smaller, so its longest word fits', () => {
    const box = { x: 0, y: 0, w: 1080, h: 1350 };
    const size = titleSize('Internationalization infrastructure for everybody', box);

    expect(size).toBeLessThan(titleSize('Made to last', box));
    expect('Internationalization'.length * size * 0.56).toBeLessThanOrEqual(1080);
  });

  it('draws the posts as still pictures in the brand colours where frames cannot run', () => {
    const pictures = starterPictures(pick());
    const svg = Buffer.from(pictures[0].content.split(',')[1], 'base64').toString();

    expect(pictures).toHaveLength(6);
    expect(pictures.every(({ kind }) => kind === ItemKind.Image)).toBe(true);
    expect(svg).toContain('data:image/webp');
    expect(svg).toContain('Things for the kitchen');
    expect(svg).not.toContain('<canvas');
  });

  it.each(Object.values(FrameFlavor))('writes titles as plain text in %s, so a click edits them', (flavor) => {
    const [first] = starterItems(pick({ posts: [{ title: 'Pots & {pans}' }, ...pick().posts.slice(1)] }), flavor);

    expect(first.content).toContain('>Pots &amp; &#123;pans&#125;</h1>');
  });

  it('writes line heights React reads as pixels, not as multiples', () => {
    expect(starterItems(pick(), FrameFlavor.React).find(({ name }) => name === 'Colours')!.content).toContain('lineHeight: "18px"');
  });

  it('leads with the brand colour and shows no colour twice', () => {
    const colours = [{ name: 'Paper', value: '#FAF7F2' }, { name: 'Page', value: '#faf7f2' }, { name: 'Brand', value: '#d9480f' }];
    const { content } = starterItems(pick({ colours }), FrameFlavor.Svelte).find(({ name }) => name === 'Colours')!;

    expect(content.indexOf('Brand')).toBeLessThan(content.indexOf('#faf7f2'));
    expect(content).not.toContain('Paper');
  });

  it('puts the real components of the app on the board', () => {
    const tile = starterItems(pick(), FrameFlavor.React).find(({ name }) => name === 'Button')!;

    expect(tile.content).toContain('from "../../../src/Button"');
    expect(tile.content).toContain('{"label":"Buy"}');
  });
});
