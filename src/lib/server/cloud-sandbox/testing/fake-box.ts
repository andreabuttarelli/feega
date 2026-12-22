import { createHash } from 'node:crypto';

const sha1 = (data: Buffer | string): string => createHash('sha1').update(data).digest('hex');

export type FakeBox = {
  files: Map<string, { bytes: Buffer; mode: string }>;
  edit: (path: string, text: string, mode?: string) => void;
  remove: (path: string) => void;
  run: (script: string) => Promise<string>;
  treeSha: () => string;
};

export function fakeBox(seed: Record<string, string> = {}): FakeBox {
  const files = new Map<string, { bytes: Buffer; mode: string }>(Object.entries(seed).map(([path, text]) => [path, { bytes: Buffer.from(text), mode: '100644' }]));
  const sorted = () => [...files.entries()].sort(([a], [b]) => a.localeCompare(b));
  const treeSha = () => sha1(sorted().map(([path, file]) => `${file.mode} ${sha1(file.bytes)} ${path}`).join('\n'));

  const run = async (script: string): Promise<string> => {
    if (script.includes('write-tree')) {
      return treeSha();
    }
    if (script.includes('ls-files -s')) {
      const range = script.match(/sed -n '(\d+),(\d+)p'/);
      const lines = sorted().map(([path, file]) => `${file.mode} ${sha1(file.bytes)} 0\t${path}`);

      return (range ? lines.slice(Number(range[1]) - 1, Number(range[2])) : lines).join('\n');
    }
    if (script.includes('--batch-check')) {
      return sorted().map(([, file]) => `${sha1(file.bytes)} ${file.bytes.length}`).join('\n');
    }

    const blob = script.match(/cat-file blob (\w+)/);
    const cut = script.match(/cut -c(\d+)-(\d+)/);
    const found = sorted().find(([, file]) => sha1(file.bytes) === blob?.[1]);

    return found ? found[1].bytes.toString('base64').slice(Number(cut![1]) - 1, Number(cut![2])) : '';
  };

  return {
    files,
    run,
    treeSha,
    edit: (path, text, mode = '100644') => void files.set(path, { bytes: Buffer.from(text), mode }),
    remove: (path) => void files.delete(path)
  };
}
