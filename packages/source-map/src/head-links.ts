import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { HEAD_FILES, headTagsOf } from './head-tags.ts';

export { headTagsOf };

const ASTRO_LAYOUTS = 'src/layouts';
const ASTRO_EXTENSION = '.astro';

function astroLayouts(root: string): string[] {
  const dir = join(root, ASTRO_LAYOUTS);
  if (!existsSync(dir)) {
    return [];
  }

  return readdirSync(dir)
    .filter((name) => name.endsWith(ASTRO_EXTENSION))
    .map((name) => `${ASTRO_LAYOUTS}/${name}`);
}

export function rootHeadOf(root: string): string {
  const files = [...HEAD_FILES, ...astroLayouts(root)].filter((file) => existsSync(join(root, file)));
  const tags = files.flatMap((file) => headTagsOf(readFileSync(join(root, file), 'utf8')));

  return [...new Set(tags)].join('\n');
}
