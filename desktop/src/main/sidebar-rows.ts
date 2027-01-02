import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ComputerChat, ComputerList } from '../../../inspect/src/host/peer/computer-lines';

export const SIDEBAR_ROWS_FILE = 'sidebar-rows.json';

type SavedComputer = { computer: string; name: string; chats: ComputerChat[]; at: number };
type SavedRows = { account: string; computers: SavedComputer[] };

const FILE_MODE = 0o600;

export const sidebarRowsPath = (data: string): string => join(data, SIDEBAR_ROWS_FILE);

const listOf = (raw: unknown): ComputerList | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const one = raw as Record<string, unknown>;
  if (typeof one.computer !== 'string' || one.computer === '' || typeof one.name !== 'string') {
    return null;
  }
  if (!Array.isArray(one.chats)) {
    return null;
  }
  const chats = one.chats.filter((row): row is ComputerChat => Boolean(row) && typeof row === 'object' && !Array.isArray(row));

  return { computer: one.computer, name: one.name, chats, rail: undefined, at: typeof one.at === 'number' && Number.isFinite(one.at) ? one.at : 0, online: false };
};

export const readSidebarRows = (data: string, account: string): ComputerList[] => {
  try {
    const parsed = JSON.parse(readFileSync(sidebarRowsPath(data), 'utf8')) as Partial<SavedRows>;
    if (!parsed || parsed.account !== account || !Array.isArray(parsed.computers)) {
      return [];
    }

    return parsed.computers.flatMap((one) => listOf(one) ?? []);
  } catch {
    return [];
  }
};

export const writeSidebarRows = (data: string, account: string, lists: readonly ComputerList[]): void => {
  const path = sidebarRowsPath(data);
  const computers = lists.map((list) => ({ computer: list.computer, name: list.name, chats: list.chats, at: list.at }));
  try {
    mkdirSync(data, { recursive: true });
    writeFileSync(path, JSON.stringify({ account, computers }, null, 2), { mode: FILE_MODE });
    chmodSync(path, FILE_MODE);
  } catch {
    return;
  }
};

export const clearSidebarRows = (data: string): void => {
  try {
    rmSync(sidebarRowsPath(data), { force: true });
  } catch {
    return;
  }
};
