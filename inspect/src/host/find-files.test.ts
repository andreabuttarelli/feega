import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findFiles, FIND_LIMIT } from './find-files';

async function project(files: string[]) {
  const root = await mkdtemp(join(tmpdir(), 'find-files-'));
  for (const file of files) {
    await mkdir(join(root, file, '..'), { recursive: true });
    await writeFile(join(root, file), '');
  }

  return root;
}

describe('finding project files for the phone', () => {
  it('lists files by a part of the path, relative to the project', async () => {
    const root = await project(['src/pricing/Slider.tsx', 'src/Hero.tsx', 'README.md']);

    expect(await findFiles(root, 'pric')).toEqual(['src/pricing/Slider.tsx']);
    expect((await findFiles(root, '')).sort()).toEqual(['README.md', 'src/Hero.tsx', 'src/pricing/Slider.tsx']);
  });

  it('never lists secrets', async () => {
    const root = await project(['.env', '.env.local', 'app/.env.production', 'keys/server.pem', '.ssh/id_rsa', '.aws/credentials', 'src/app.ts']);

    expect(await findFiles(root, '')).toEqual(['src/app.ts']);
    expect(await findFiles(root, 'env')).toEqual([]);
  });

  it('leaves out dependencies, build output and version control', async () => {
    const root = await project(['node_modules/a/index.js', '.git/HEAD', 'dist/app.js', 'src/app.ts']);

    expect(await findFiles(root, '')).toEqual(['src/app.ts']);
  });

  it('does not follow a link out of the project', async () => {
    const root = await project(['src/app.ts']);
    const outside = await project(['secret.txt']);
    await symlink(outside, join(root, 'out'));

    expect(await findFiles(root, '')).toEqual(['src/app.ts']);
  });

  it('stops at a fixed number of answers', async () => {
    const root = await project(Array.from({ length: FIND_LIMIT + 20 }, (_, n) => `f/${n}.ts`));

    expect(await findFiles(root, '')).toHaveLength(FIND_LIMIT);
  });
});
