import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export type PageShareApi = {
  publish: (input: { title: string; html: string }) => Promise<{ id: string; url: string }>;
  revoke: (id: string) => Promise<void>;
};

export type PageShareRecord = { id: string; url: string; at: string };

export const SHARE_HTML_MAX_BYTES = 900_000;

export const SAID = {
  notPage: 'Only a page can be shared',
  owner: 'Only the owner can share a page',
  ownerAuto: 'Only the owner can change auto-update',
  signIn: 'Sign in to Feega to share a page',
  tooLarge: 'This page is too large to share',
  stopped: (reason: string) => `Could not stop sharing: ${reason}`,
  failed: (reason: string) => `Could not share this page: ${reason}`
};

const SHARES_FILE = join('.feega', 'cache', 'page-shares.json');
const JSON_INDENT = 2;

export function pageShares(root: string) {
  const file = join(root, SHARES_FILE);

  async function read(): Promise<Record<string, PageShareRecord>> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as Record<string, PageShareRecord>;
    } catch {
      return {};
    }
  }

  async function write(all: Record<string, PageShareRecord>): Promise<void> {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(all, null, JSON_INDENT));
  }

  return {
    read,
    put: async (view: string, record: PageShareRecord) => write({ ...(await read()), [view]: record }),
    drop: async (view: string) => {
      const { [view]: _gone, ...rest } = await read();
      await write(rest);
    }
  };
}
