import { describe, expect, it } from 'vitest';
import { Handling, Kind, LIMITS, MAX_FILE_BYTES, MAX_IMAGE_BYTES, KINDS, admit, kindOf, mentionOf, pathsOfDrop, type Candidate } from './attachments';

const MB = 1024 * 1024;
const file = (name: string, size = 10, mimeType = ''): Candidate => ({ name, mimeType, size });
const held = (images: number, others = 0) => ({ images, total: images + others });

describe('the kind table', () => {
  it.each([
    ['photo.PNG', '', Kind.Image],
    ['a.jpeg', '', Kind.Image],
    ['x', 'image/webp', Kind.Image],
    ['report.pdf', 'application/pdf', Kind.Pdf],
    ['notes.md', '', Kind.Text],
    ['data.csv', '', Kind.Text],
    ['readme', 'text/plain', Kind.Text],
    ['App.svelte', '', Kind.Code],
    ['index.ts', '', Kind.Code],
    ['archive.zip', 'application/zip', Kind.Other],
    ['mystery.xyz', '', Kind.Other]
  ])('%s is %s', (name, mimeType, kind) => {
    expect(kindOf(name, mimeType)).toBe(kind);
  });

  it('has one row per kind', () => {
    expect(Object.keys(KINDS).sort()).toEqual(Object.values(Kind).sort());
  });

  it('inlines images, saves documents, and passes folders by absolute path', () => {
    expect(KINDS[Kind.Image].handling).toBe(Handling.Inline);
    expect(KINDS[Kind.Pdf].handling).toBe(Handling.Save);
    expect(KINDS[Kind.Other].handling).toBe(Handling.Save);
    expect(KINDS[Kind.Folder].handling).toBe(Handling.Absolute);
    expect(KINDS[Kind.Folder].maxBytes).toBeNull();
  });
});

describe('the limits', () => {
  it('takes up to 10 attachments, 5 of them images', () => {
    expect(LIMITS).toEqual({ files: 10, images: 5 });
    expect(MAX_IMAGE_BYTES).toBe(5 * MB);
    expect(MAX_FILE_BYTES).toBe(20 * MB);
  });

  it('accepts any file', () => {
    const out = admit(held(0), [file('a.pdf'), file('b.md'), file('c.bin'), file('d.png')], true);

    expect(out.accepted.map((c) => c.name)).toEqual(['a.pdf', 'b.md', 'c.bin', 'd.png']);
    expect(out.refusals).toEqual([]);
  });

  it('refuses a sixth image and says why', () => {
    const out = admit(held(5), [file('six.png')], true);

    expect(out.accepted).toEqual([]);
    expect(out.refusals).toEqual(['"six.png" left out: a message takes up to 5 images.']);
  });

  it('refuses an eleventh attachment and says why', () => {
    const out = admit(held(0, 10), [file('x.md')], true);

    expect(out.refusals).toEqual(['"x.md" left out: a message takes up to 10 attachments.']);
  });

  it('keeps what fits when a batch overflows', () => {
    const out = admit(held(0, 8), [file('a.md'), file('b.md'), file('c.md')], true);

    expect(out.accepted.map((c) => c.name)).toEqual(['a.md', 'b.md']);
    expect(out.refusals).toHaveLength(1);
  });

  it('refuses an image over 5 MB', () => {
    const out = admit(held(0), [file('big.png', 5 * MB + 1)], true);

    expect(out.refusals).toEqual(['"big.png" is 5.0 MB. Images can be up to 5 MB.']);
  });

  it('refuses a document over 20 MB', () => {
    const out = admit(held(0), [file('big.pdf', 24 * MB)], true);

    expect(out.refusals).toEqual(['"big.pdf" is 24.0 MB. PDFs can be up to 20 MB.']);
  });

  it('accepts a document of 20 MB and a reference of any size', () => {
    const out = admit(held(0), [file('ok.pdf', 20 * MB), { name: 'huge', mimeType: '', size: 9000 * MB, path: '/p/huge' }], true);

    expect(out.refusals).toEqual([]);
    expect(out.accepted).toHaveLength(2);
  });

  it('refuses images for an agent that cannot read them, and still takes files', () => {
    const out = admit(held(0), [file('a.png'), file('b.md')], false);

    expect(out.accepted.map((c) => c.name)).toEqual(['b.md']);
    expect(out.refusals).toEqual(['"a.png" left out: this agent can\'t read images.']);
  });

  it('counts references as attachments but never as images', () => {
    const out = admit(held(5), [{ name: 'a.png', mimeType: 'image/png', size: 0, path: '/p/a.png' }], true);

    expect(out.accepted).toHaveLength(1);
  });
});

describe('dropped paths', () => {
  it('reads a VS Code Explorer drop from text/uri-list', () => {
    expect(pathsOfDrop({ uriList: 'file:///Users/me/app/src/a%20b.ts\r\nfile:///Users/me/app/src/c.ts' })).toEqual(['/Users/me/app/src/a b.ts', '/Users/me/app/src/c.ts']);
  });

  it('reads a VS Code editor tab from application/vnd.code.uri-list', () => {
    expect(pathsOfDrop({ vscodeUriList: 'file:///Users/me/app/src/a.ts' })).toEqual(['/Users/me/app/src/a.ts']);
  });

  it('reads resourceurls, a JSON array', () => {
    expect(pathsOfDrop({ resourceUrls: '["file:///Users/me/app/a.ts","file:///Users/me/app/b.ts"]' })).toEqual(['/Users/me/app/a.ts', '/Users/me/app/b.ts']);
  });

  it('reads a Finder drop, a folder with a trailing slash', () => {
    expect(pathsOfDrop({ uriList: '# from Finder\r\nfile:///Users/me/My%20Folder/\r\n' })).toEqual(['/Users/me/My Folder']);
  });

  it('lists a path once, even when three formats carry it', () => {
    const uri = 'file:///Users/me/app/a.ts';

    expect(pathsOfDrop({ uriList: uri, vscodeUriList: uri, resourceUrls: JSON.stringify([uri]) })).toEqual(['/Users/me/app/a.ts']);
  });

  it('ignores web links and broken input', () => {
    expect(pathsOfDrop({ uriList: 'https://example.com/a', resourceUrls: 'not json' })).toEqual([]);
  });

  it('reads a Windows path', () => {
    expect(pathsOfDrop({ uriList: 'file:///C:/work/app/a.ts' })).toEqual(['C:/work/app/a.ts']);
  });
});

describe('the mention in the message', () => {
  it('names a saved file like an @file mention', () => {
    expect(mentionOf(Kind.Pdf, '.feega/attachments/c1/report.pdf')).toBe('@.feega/attachments/c1/report.pdf');
  });

  it('notes a binary or unknown type', () => {
    expect(mentionOf(Kind.Other, '.feega/attachments/c1/a.zip')).toBe('@.feega/attachments/c1/a.zip (binary or unknown type, it may not be readable)');
  });

  it('marks a folder', () => {
    expect(mentionOf(Kind.Folder, '/Users/me/My Folder')).toBe('@/Users/me/My Folder (folder, explore it with your tools)');
  });
});
