import { describe, expect, it } from 'vitest';
import type { FigmaApi } from '../../../../inspect/src/host/figma-import';
import { figmaTokens } from './figma-tokens';

const IMPORTED = { tokens: [], outcome: 'ok' };

const apiOf = (tokens: FigmaApi['tokens']): FigmaApi => ({ status: async () => ({ team: 't', connected: true, connectedBy: null, canManage: true }), connect: async () => ({ redirectUrl: 'https://connect.example/figma' }), tokens });

describe('figmaTokens', () => {
  it('reads the tokens through the team connection', async () => {
    const read: string[] = [];
    const tokens = figmaTokens({ api: apiOf(async (file) => (read.push(file), IMPORTED)), openExternal: () => undefined });

    expect(await tokens('https://figma.com/design/abc')).toEqual(IMPORTED);
    expect(read).toEqual(['https://figma.com/design/abc']);
  });

  it('leads to connecting when the team has not connected Figma', async () => {
    const opened: string[] = [];
    const tokens = figmaTokens({ api: apiOf(async () => Promise.reject(new Error('not_connected'))), openExternal: (url) => void opened.push(url) });

    await expect(tokens('file')).rejects.toThrow('not_connected');
    expect(opened).toEqual(['https://connect.example/figma']);
  });

  it('does not open the connection page for other failures', async () => {
    const opened: string[] = [];
    const tokens = figmaTokens({ api: apiOf(async () => Promise.reject(new Error('bad_file_link'))), openExternal: (url) => void opened.push(url) });

    await expect(tokens('file')).rejects.toThrow('bad_file_link');
    expect(opened).toEqual([]);
  });
});
