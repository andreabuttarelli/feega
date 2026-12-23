import { describe, expect, it } from 'vitest';
import { dragCarriesFiles, labelOf, pastedSources, sourcesOf } from './browser-intake';

const fakeFile = (name: string, text: string) => ({ name, text: async () => text });

describe('what the browser hands over', () => {
  it('reads dropped files by name and text', async () => {
    expect(await sourcesOf([fakeFile('.env', 'A=1'), fakeFile('.env.local', 'B=2')])).toEqual([
      { name: '.env', text: 'A=1' },
      { name: '.env.local', text: 'B=2' }
    ]);
  });

  it('turns pasted text into one source, nothing when it is blank', () => {
    expect(pastedSources('A=1\nB=2')).toEqual([{ name: 'pasted', text: 'A=1\nB=2' }]);
    expect(pastedSources('  \n ')).toEqual([]);
  });

  it('lights up for a drag that carries files, not for dragged text', () => {
    expect(dragCarriesFiles(['Files'])).toBe(true);
    expect(dragCarriesFiles(['text/plain'])).toBe(false);
    expect(dragCarriesFiles([])).toBe(false);
  });

  it('names what was read for the one line summary', () => {
    expect(labelOf([{ name: '.env', text: '' }, { name: '.env.local', text: '' }])).toBe('.env, .env.local');
    expect(labelOf(pastedSources('A=1'))).toBe('pasted text');
  });
});
