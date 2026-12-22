import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = { w: 1280, h: 800 };
const GAP = 80;
const COLUMNS = 10;
const LOC = /<loc>([^<]+)<\/loc>/g;
const PREFIX = 'strain-';
const EXTRAS = 20;
const MIXED_PAGES = 25;
const COMPONENT = 'src/lib/site/Mark.svelte';
const PICTURE = /\.(png|jpe?g|webp)$/;
const NOT_IN_SITEMAP = ['/download/thanks', '/pitch', '/pitch/print', '/plugins/icons', '/tools/ai-slop-checker/report'];

type Placed = { id: string; kind: string; x: number; y: number; w: number; h: number; author: null; source: string };
export type Strain = { id: string; title: string; pages: number; items: number };

const locations = async (url: string) => [...(await (await fetch(url)).text()).matchAll(LOC)].map((found) => new URL(found[1]).pathname);

export async function routesOf(app: string): Promise<string[]> {
  const maps = await locations(new URL('/sitemap.xml', app).href);
  const listed = (await Promise.all(maps.map((path) => locations(new URL(path, app).href)))).flat();
  const wanted = [...new Set([...listed, ...NOT_IN_SITEMAP])];
  const real: string[] = [];
  for (const path of wanted) {
    (await fetch(new URL(path, app), { redirect: 'manual' })).status === 200 && real.push(path);
  }

  return real;
}

const cell = (i: number) => ({ x: (i % COLUMNS) * (PAGE.w + GAP), y: Math.floor(i / COLUMNS) * (PAGE.h + GAP) });

function picturesIn(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((one) => one.isFile() && PICTURE.test(one.name)).map((one) => join(one.parentPath, one.name));
}

function write(project: string, id: string, title: string, routes: string[], mixed: boolean): Strain {
  const dir = join(project, '.feega/boards', id);
  mkdirSync(dir, { recursive: true });
  const items: Placed[] = [];
  const put = (kind: string, name: string, ext: string, content: string | null, size = PAGE) => {
    items.push({ id: name, kind, ...cell(items.length), ...size, author: null, source: `${name}.${ext}` });
    content !== null && writeFileSync(join(dir, `${name}.${ext}`), content);
  };

  put('text', 'note', 'md', '# Every page\n\nA note to type in.', { w: 600, h: 200 });
  routes.forEach((route, i) => put('view', `p${i}`, 'json', JSON.stringify({ route, device: 'desktop', scroll: { top: 0, inner: [] }, steps: [] })));
  if (mixed) {
    const pictures = picturesIn(join(project, 'static')).slice(0, EXTRAS);
    for (let i = 0; i < EXTRAS; i++) {
      put('component', `c${i}`, 'json', JSON.stringify({ file: COMPONENT, export: 'default', variants: [{ name: 'Default', props: {} }] }), { w: 300, h: 200 });
      put('text', `t${i}`, 'md', `## Note ${i}\n\nA few words beside the pages.`, { w: 400, h: 200 });
      const picture = pictures[i % pictures.length];
      const ext = picture.split('.').pop()!;
      put('image', `i${i}`, ext, null, { w: 800, h: 500 });
      copyFileSync(picture, join(dir, `i${i}.${ext}`));
    }
  }
  writeFileSync(join(dir, 'board.json'), JSON.stringify({ title, items }));

  return { id, title, pages: routes.length, items: items.length };
}

export function seedStrain(project: string, routes: string[], sizes: number[]): Strain[] {
  rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
  const counts = [...new Set([...sizes.filter((size) => size < routes.length), routes.length])];

  return [...counts.map((count) => write(project, `${PREFIX}${count}`, `Strain ${count}`, routes.slice(0, count), false)), write(project, `${PREFIX}mix`, 'Strain mix', routes.slice(0, MIXED_PAGES), true)];
}
