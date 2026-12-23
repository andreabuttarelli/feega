import { stat } from 'node:fs/promises';
import { scanProject } from './project-scan';

export async function sourceStamp(root: string): Promise<string> {
  const { sheets, sources } = await scanProject(root, Infinity);
  const parts = await Promise.all(
    [...sheets, ...sources].map(async (path) => {
      const info = await stat(path).catch(() => null);

      return info ? `${path}:${info.mtimeMs}:${info.size}` : `${path}:gone`;
    })
  );

  return parts.sort().join('\n');
}
