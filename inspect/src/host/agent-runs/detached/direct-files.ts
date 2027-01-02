import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { AgentFiles } from '../../ai/agent-session';
import { placed, slice } from '../../ai/placed-files';

export const directFiles = (cwd: string, directories: string[]): AgentFiles => ({
  read: async (path, from, count) => {
    const { root, rel } = placed([cwd, ...directories], path);

    return slice(await readFile(join(root, rel), 'utf8'), from, count);
  },
  write: async (path, content) => {
    const { root, rel } = placed([cwd, ...directories], path);
    await mkdir(dirname(join(root, rel)), { recursive: true });
    await writeFile(join(root, rel), content);
  }
});
