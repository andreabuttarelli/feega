export type ReadFile = (path: string) => Promise<string | null>;

export const joinPath = (...paths: string[]): string => {
  const parts: string[] = [];
  for (const part of paths.join('/').split('/')) {
    if (part === '..') {
      parts.pop();
      continue;
    }
    if (part && part !== '.') {
      parts.push(part);
    }
  }

  return parts.join('/');
};

export const dirOf = (file: string): string => file.split('/').slice(0, -1).join('/');

export const hashOf = (text: string): string => {
  let hash = 5381;
  for (const char of text) {
    hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  }

  return (hash >>> 0).toString(36);
};

export async function firstOf(read: ReadFile, paths: string[]): Promise<{ path: string; text: string } | null> {
  for (const path of paths) {
    const text = await read(path);
    if (text !== null) {
      return { path, text };
    }
  }

  return null;
}
