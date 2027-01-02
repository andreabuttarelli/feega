import { chmodSync, existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ComputerList } from '../../../inspect/src/host/peer/computer-lines';
import {
  clearSidebarRows,
  readSidebarRows,
  sidebarRowsPath,
  SIDEBAR_ROWS_FILE,
  writeSidebarRows
} from './sidebar-rows';

const dir = () => mkdtempSync(join(tmpdir(), 'feega-sidebar-rows-'));

const LIST: ComputerList = {
  computer: 'studio',
  name: 'Studio',
  chats: [{ id: 'c1', title: 'Hero', agent: 'claude' }],
  rail: undefined,
  at: 10,
  online: true
};

describe('saved sidebar rows', () => {
  it('writes one 0600 file for the signed in account and reads it back offline', () => {
    const data = dir();
    writeSidebarRows(data, 'ada@x.test', [LIST]);

    const file = join(data, SIDEBAR_ROWS_FILE);
    expect(sidebarRowsPath(data)).toBe(file);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readSidebarRows(data, 'ada@x.test')).toEqual([{ computer: 'studio', name: 'Studio', chats: LIST.chats, rail: undefined, at: 10, online: false }]);
    expect(readSidebarRows(data, 'other@x.test')).toEqual([]);
  });

  it('keeps the file private when it already existed with another mode', () => {
    const data = dir();
    writeFileSync(join(data, SIDEBAR_ROWS_FILE), '{}');
    chmodSync(join(data, SIDEBAR_ROWS_FILE), 0o644);

    writeSidebarRows(data, 'ada@x.test', [LIST]);

    expect(statSync(join(data, SIDEBAR_ROWS_FILE)).mode & 0o777).toBe(0o600);
  });

  it('removes the file on clear or on a broken file', () => {
    const data = dir();
    writeSidebarRows(data, 'ada@x.test', [LIST]);
    clearSidebarRows(data);
    expect(existsSync(join(data, SIDEBAR_ROWS_FILE))).toBe(false);

    const broken = dir();
    writeFileSync(join(broken, SIDEBAR_ROWS_FILE), 'not json');
    expect(readSidebarRows(broken, 'ada@x.test')).toEqual([]);
  });
});
