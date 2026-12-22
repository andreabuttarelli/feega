import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { NavResult } from './nav-ops';
import { NAV_FILE, parseNav, EMPTY_NAV, type Nav, type ParsedNav } from './nav-spec';

export type Changed = { ok: true } | { ok: false; problem: string };

const JSON_INDENT = 2;

export function navStore(root: string) {
  const file = join(root, NAV_FILE);

  async function read(): Promise<ParsedNav> {
    const text = await readFile(file, 'utf8').catch(() => null);

    return text === null ? { nav: EMPTY_NAV, ignored: [] } : parseNav(text);
  }

  async function replace(next: Nav): Promise<Changed> {
    const parsed = parseNav(JSON.stringify(next));
    if (parsed.ignored.length > 0) {
      return { ok: false, problem: parsed.ignored[0].reason };
    }
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, `${JSON.stringify(parsed.nav, null, JSON_INDENT)}\n`);

    return { ok: true };
  }

  async function change(op: (nav: Nav) => NavResult): Promise<Changed> {
    const result = op((await read()).nav);

    return 'problem' in result ? { ok: false, problem: result.problem } : replace(result.nav);
  }

  return { read, replace, change };
}
