import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanFileName, saveFileInto } from './save-file';

describe('the host save handler', () => {
  it('cleans the name and writes the exact bytes inside the folder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-save-'));
    const bytes = Buffer.from([0, 1, 2, 127, 128, 255]);
    const saved = await saveFileInto(dir, '../../.zshrc', bytes.toString('base64'));

    expect(saved).toEqual({ ok: true, file: join(dir, 'zshrc') });
    expect(readFileSync(join(dir, 'zshrc'))).toEqual(bytes);
    expect(readdirSync(dir)).toEqual(['zshrc']);
  });

  it('keeps names with windows separators and nested paths in the folder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-save-'));

    expect(cleanFileName('..\\..\\evil.txt')).toBe('evil.txt');
    expect(cleanFileName('a/b/photo.png')).toBe('photo.png');
    expect(cleanFileName('..')).toBe('download');
    expect(cleanFileName('.')).toBe('download');
    expect(cleanFileName('a:b?.txt')).toBe('a-b-.txt');

    const saved = await saveFileInto(dir, '..\\..\\evil.txt', Buffer.from('ok').toString('base64'));

    expect(saved.ok && saved.file).toBe(join(dir, 'evil.txt'));
    expect(readdirSync(dir)).toEqual(['evil.txt']);
  });
});
