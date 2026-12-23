import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE_ROOT = path.resolve(__dirname, '..');
const SOURCE_DIRS = ['app', 'src'];
const SOURCE_FILE = /\.tsx?$/;
const RELATIVE_IMPORT = /from\s+'(\.[^']*)'/g;

const sourcesIn = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? sourcesIn(file) : SOURCE_FILE.test(name) ? [file] : [];
  });

const outsideImports = (): { file: string; target: string }[] =>
  SOURCE_DIRS.flatMap((dir) => sourcesIn(path.join(MOBILE_ROOT, dir))).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(RELATIVE_IMPORT)]
      .map((match) => ({ file, target: path.resolve(path.dirname(file), match[1]) }))
      .filter(({ target }) => !target.startsWith(MOBILE_ROOT + path.sep))
  );

const watchedFolders = (): string[] => {
  const load = createRequire(path.join(MOBILE_ROOT, 'metro.config.js'));
  return load('./metro.config.js').watchFolders;
};

describe('metro config', () => {
  it('watches every folder outside mobile that the app imports', () => {
    const watched = watchedFolders();
    const unwatched = outsideImports().filter(
      ({ target }) => !watched.some((folder) => target === folder || target.startsWith(folder + path.sep))
    );

    expect(unwatched.map(({ file, target }) => `${path.relative(MOBILE_ROOT, file)} -> ${target}`)).toEqual([]);
  });
});
