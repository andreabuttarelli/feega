import { Ground, brandOf, postColours } from './post-palette';

export enum Look {
  Orb = 'orb',
  Sun = 'sun',
  Wave = 'wave',
  Bloom = 'bloom',
  Ribbon = 'ribbon',
  Mosaic = 'mosaic'
}

export enum Mood {
  Dark = 'dark',
  Light = 'light'
}

export type Post = { title: string; look?: Look };

export type Box = { x: number; y: number; w: number; h: number };

export type Placed = { look: Look; title: string; box: Box; colours: [string, string, string, string]; ink: string; size: number };

export const POSTS_WIDTH = 1800;
export const POSTS_GAP = 84;
export const FEWEST_POSTS = 3;
export const MOST_POSTS = 4;

const GROUNDS: Record<Look, Ground> = { [Look.Orb]: Ground.Dark, [Look.Sun]: Ground.Dark, [Look.Wave]: Ground.Dark, [Look.Bloom]: Ground.Brand, [Look.Ribbon]: Ground.Paper, [Look.Mosaic]: Ground.Paper };

const SETS: Record<Mood, Look[]> = {
  [Mood.Dark]: [Look.Orb, Look.Bloom, Look.Ribbon, Look.Wave],
  [Mood.Light]: [Look.Ribbon, Look.Sun, Look.Bloom, Look.Mosaic]
};

const SIDE = POSTS_WIDTH - 1080 - POSTS_GAP;
const TALL = 800;

const SLOTS: Box[] = [
  { x: 0, y: 0, w: 1080, h: 1350 },
  { x: 1080 + POSTS_GAP, y: 0, w: SIDE, h: TALL },
  { x: 1080 + POSTS_GAP, y: TALL + POSTS_GAP, w: SIDE, h: 1350 - TALL - POSTS_GAP },
  { x: 0, y: 1350 + POSTS_GAP, w: POSTS_WIDTH, h: 620 }
];

const NEIGHBOURS = 3;
const PORTRAIT = 0.8;
const PAD_SHARE = 0.067;
const SIZES = [0.17, 0.15, 0.128, 0.116, 0.104, 0.092, 0.08, 0.07, 0.06, 0.05];
const BIG_ONLY_WIDE = 2;
const LETTER = 0.56;
const TIGHT = 0.98;
const TITLE_SHARE = 0.4;
const WIDE_SHARE = 0.56;

export const unitOf = ({ w, h }: Box): number => Math.min(w, h * PORTRAIT);

export const padOf = (box: Box): number => Math.round(unitOf(box) * PAD_SHARE);

const NEARLY = 1.05;

export const isWide = (box: Box): boolean => box.w > unitOf(box) * NEARLY;

export const roomOf = (box: Box): number => Math.round((isWide(box) ? box.w * WIDE_SHARE : box.w) - padOf(box) * 2);

function linesOf(title: string, size: number, room: number): number {
  let lines = 1;
  let used = 0;
  for (const word of title.split(/\s+/)) {
    const wide = (word.length + 1) * size * LETTER;
    if (used > 0 && used + wide > room) {
      lines += 1;
      used = 0;
    }
    used += wide;
  }

  return lines;
}

export function titleSize(title: string, box: Box): number {
  const room = roomOf(box);
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const fits = (size: number): boolean => longest * size * LETTER <= room && linesOf(title, size, room) * size * TIGHT <= box.h * TITLE_SHARE;
  const sizes = SIZES.slice(isWide(box) ? 0 : BIG_ONLY_WIDE).map((share) => Math.round(unitOf(box) * share));

  return sizes.find(fits) ?? sizes.at(-1)!;
}

export const linesFor = (box: Box, size: number): number => Math.max(1, Math.floor((box.h * TITLE_SHARE) / (size * TIGHT)));

function looksFor(posts: Post[], mood: Mood): Look[] {
  const asked = posts.flatMap(({ look }) => look ?? []);
  const beside = asked.slice(0, NEIGHBOURS).map((look) => GROUNDS[look]);
  const varied = asked.length === posts.length && new Set(asked).size === asked.length && new Set(beside).size === beside.length;

  return varied ? asked : SETS[mood];
}

export function placedPosts(posts: Post[], mood: Mood, accent: string, colours: string[]): Placed[] {
  const shown = posts.slice(0, MOST_POSTS);
  const brand = brandOf(accent, colours);
  const looks = looksFor(shown, mood);

  return shown.map(({ title }, at) => ({ look: looks[at], title, box: SLOTS[at], ...postColours(brand, GROUNDS[looks[at]]), size: titleSize(title, SLOTS[at]) }));
}

export const heightOf = (posts: Placed[]): number => Math.max(...posts.map(({ box }) => box.y + box.h));
