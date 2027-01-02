import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MOBILE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIRS = ['src', 'app'];
const SHARED_MODELS = [resolve(MOBILE_ROOT, '..', 'packages', 'faces', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'swipe-model', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'desktop-ui', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'app-bridge', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'pixel-art', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'pixel-wave', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'share-protocol', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'project-tint', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'opening-progress', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'cloud-limit', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'chat-mirror', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'direct-answer', 'src'), resolve(MOBILE_ROOT, '..', 'packages', 'rail-sync', 'src')];
const RELATIVE_IMPORT = /from\s+['"](\.[^'"]*)['"]/g;

function sourcesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourcesIn(full);
    }

    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('mobile boundary', () => {
  it('imports nothing from outside mobile/', () => {
    const escapes = SOURCE_DIRS.flatMap((dir) => sourcesIn(join(MOBILE_ROOT, dir))).flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      const targets = [...text.matchAll(RELATIVE_IMPORT)].map((match) => resolve(dirname(file), match[1]));

      return targets.filter((target) => !target.startsWith(MOBILE_ROOT) && !SHARED_MODELS.some((model) => target.startsWith(model))).map((target) => `${file} -> ${target}`);
    });

    expect(escapes).toEqual([]);
  });
});
