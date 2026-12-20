import { describe, expect, it } from 'vitest';
import { carriesFiles, intakesOfDrop, intakesOfFiles, type DropSource } from './ai-intake';

const source = (data: Record<string, string>, files: File[] = []): DropSource => ({ types: Object.keys(data), getData: (type) => data[type] ?? '', files });

describe('what a drop carries', () => {
  it('turns a VS Code Explorer drop into file references with their names', () => {
    const out = intakesOfDrop(source({ 'text/uri-list': 'file:///work/app/src/a%20b.ts\r\nfile:///work/app/src' }));

    expect(out).toEqual([
      { name: 'a b.ts', mimeType: '', size: 0, path: '/work/app/src/a b.ts' },
      { name: 'src', mimeType: '', size: 0, path: '/work/app/src' }
    ]);
  });

  it('turns an editor tab into a file reference', () => {
    expect(intakesOfDrop(source({ resourceurls: '["file:///work/app/a.ts"]' })).map((i) => i.path)).toEqual(['/work/app/a.ts']);
  });

  it('turns a Finder drop in the desktop app into references, except for images', () => {
    const files = [new File(['x'], 'brief.pdf', { type: 'application/pdf' }), new File(['x'], 'shot.png', { type: 'image/png' }), new File([], 'assets')];
    const pathOf = (file: File) => `/Users/me/${file.name}`;

    const out = intakesOfDrop(source({}, files), pathOf);

    expect(out.map((i) => i.path)).toEqual(['/Users/me/brief.pdf', undefined, '/Users/me/assets']);
    expect(out[1]?.file).toBe(files[1]);
  });

  it('reads files by content when no path is known', () => {
    const out = intakesOfFiles([new File(['x'], 'notes.md')]);

    expect(out[0]?.file?.name).toBe('notes.md');
    expect(out[0]?.path).toBeUndefined();
  });

  it('knows a drag that carries files or paths', () => {
    expect(carriesFiles(['Files'])).toBe(true);
    expect(carriesFiles(['text/uri-list'])).toBe(true);
    expect(carriesFiles(['resourceurls'])).toBe(true);
    expect(carriesFiles(['text/plain'])).toBe(false);
  });
});
