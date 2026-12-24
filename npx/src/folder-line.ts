export type FolderAsk = { dir: string; path: string };

const PREFIX = 'feega-folder ';

export const folderLine = (ask: FolderAsk): string => `${PREFIX}${JSON.stringify(ask)}\n`;

const folderOf = (line: string): FolderAsk | null => {
  if (!line.startsWith(PREFIX)) {
    return null;
  }
  try {
    const ask = JSON.parse(line.slice(PREFIX.length)) as Partial<FolderAsk>;

    return typeof ask.dir === 'string' && typeof ask.path === 'string' ? { dir: ask.dir, path: ask.path } : null;
  } catch {
    return null;
  }
};

export const folderFrom = (input: NodeJS.ReadableStream): Promise<FolderAsk> =>
  new Promise((resolve) => {
    let buffer = '';

    const hear = (chunk: Buffer | string) => {
      buffer += String(chunk);
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      const ask = lines.map(folderOf).find((one) => one !== null);
      if (ask) {
        input.off('data', hear);
        input.resume();
        resolve(ask);
      }
    };

    input.on('data', hear);
  });
