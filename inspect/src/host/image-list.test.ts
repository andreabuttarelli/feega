import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IMAGE_LIST_CAP, PREVIEW_CAP, listImages, previewsOf } from './image-copy';

const BYTES = new Uint8Array([1]);

function app(deps: Record<string, string>, files: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-list-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: deps }));
  for (const file of files) {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), BYTES);
  }

  return dir;
}

describe('listImages', () => {
  it('lists images of the public folder as site urls', async () => {
    const dir = app({ react: '1' }, ['public/logo.svg', 'public/images/a.png', 'public/notes.txt']);

    expect(await listImages(dir)).toEqual(['/images/a.png', '/logo.svg']);
  });

  it('reads the static folder of a SvelteKit app', async () => {
    const dir = app({ '@sveltejs/kit': '2' }, ['static/hero.webp']);

    expect(await listImages(dir)).toEqual(['/hero.webp']);
  });

  it('is empty when the folder has no images', async () => {
    expect(await listImages(app({ react: '1' }, ['public/a.txt']))).toEqual([]);
  });

  it('stops at the cap', async () => {
    const files = Array.from({ length: IMAGE_LIST_CAP + 5 }, (_, n) => `public/i${n}.png`);

    expect(await listImages(app({ react: '1' }, files))).toHaveLength(IMAGE_LIST_CAP);
  });
});

describe('previewsOf', () => {
  it('gives a data url for each listed image', async () => {
    const dir = app({ react: '1' }, ['public/a.png']);

    expect(await previewsOf(dir, ['/a.png'])).toEqual({ '/a.png': expect.stringMatching(/^data:image\/png;base64,/) });
  });

  it('skips an image that is not there', async () => {
    expect(await previewsOf(app({ react: '1' }, []), ['/gone.png'])).toEqual({});
  });

  it('previews only the first few', async () => {
    const files = Array.from({ length: PREVIEW_CAP + 3 }, (_, n) => `public/i${n}.png`);
    const dir = app({ react: '1' }, files);

    expect(Object.keys(await previewsOf(dir, files.map((f) => f.replace('public', ''))))).toHaveLength(PREVIEW_CAP);
  });
});
