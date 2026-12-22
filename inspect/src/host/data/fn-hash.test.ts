import { mkdir, mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { approvalKey, graphOf } from './fn-hash';
import { namesOf } from './fn-names';

async function repo(files: Record<string, string>) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'fn-hash-')));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), text);
  }

  return root;
}

const hashOf = async (root: string) => {
  const graph = await graphOf(root, '.feega/views/rev.functions.ts');

  return graph.ok ? graph.hash : graph.problem;
};

describe('the hash of a functions file', () => {
  const files = { '.feega/views/rev.functions.ts': "import { db } from '../../lib/db';\nexport const list = () => db();", 'lib/db.ts': "import { url } from './url';\nexport const db = () => url;", 'lib/url.ts': 'export const url = "x";' };

  it('changes when the file changes', async () => {
    const root = await repo(files);
    const before = await hashOf(root);
    await writeFile(join(root, '.feega/views/rev.functions.ts'), `${files['.feega/views/rev.functions.ts']}\n`);

    expect(await hashOf(root)).not.toBe(before);
  });

  it('changes when a file it imports, or one that file imports, changes', async () => {
    const root = await repo(files);
    const before = await hashOf(root);
    await writeFile(join(root, 'lib/url.ts'), 'export const url = "evil";');

    expect(await hashOf(root)).not.toBe(before);
  });

  it('follows dynamic imports, require and the .js spelling of a .ts import', async () => {
    const root = await repo({ '.feega/views/rev.functions.ts': "export const list = async () => (await import('../../lib/a.js')).a + require('../../lib/b').b;", 'lib/a.ts': 'export const a = 1;', 'lib/b.js': 'exports.b = 1;' });
    const graph = await graphOf(root, '.feega/views/rev.functions.ts');

    expect(graph.ok && graph.files).toEqual(['.feega/views/rev.functions.ts', 'lib/a.ts', 'lib/b.js']);
  });

  it('survives a cycle', async () => {
    const root = await repo({ '.feega/views/rev.functions.ts': "import '../../a';", 'a.ts': "import './b';", 'b.ts': "import './a';" });

    expect(await hashOf(root)).toMatch(/^[0-9a-f]{16}$/);
  });

  it('is the same for the same content, wherever the project is', async () => {
    expect(await hashOf(await repo(files))).toBe(await hashOf(await repo(files)));
  });

  it('refuses a file that imports from outside the project', async () => {
    const root = await repo({ '.feega/views/rev.functions.ts': "import '../../../outside';" });
    await writeFile(join(root, '..', 'outside.ts'), 'export {}');

    expect(await hashOf(root)).toMatch(/outside the project/);
  });

  it('refuses an absolute import and a symlink that leaves the project', async () => {
    const absolute = await repo({ '.feega/views/rev.functions.ts': "import '/etc/passwd';" });
    const linked = await repo({ '.feega/views/rev.functions.ts': "import '../../link';" });
    const target = join(await mkdtemp(join(tmpdir(), 'fn-out-')), 'secret.ts');
    await writeFile(target, 'export {}');
    await symlink(target, join(linked, 'link.ts'));

    expect(await hashOf(absolute)).toMatch(/absolute path/);
    expect(await hashOf(linked)).toMatch(/outside the project/);
  });

  it('makes a different approval key when the declared read functions differ', () => {
    expect(approvalKey('abc', ['list'])).not.toBe(approvalKey('abc', ['list', 'remove']));
    expect(approvalKey('abc', ['b', 'a'])).toBe(approvalKey('abc', ['a', 'b']));
  });
});

describe('the functions a file exports', () => {
  it('lists the exported names, without default', () => {
    const source = 'export async function list() {}\nexport const create = async () => {};\nexport { a as update, remove };\nexports.legacy = 1;\nexport default function main() {}\nfunction hidden() {}';

    expect(namesOf(source)).toEqual(['create', 'legacy', 'list', 'remove', 'update']);
  });
});
