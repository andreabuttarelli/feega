import { describe, expect, it } from 'vitest';
import { markdown, messageImages } from './ai-markdown';
import { FileKind, fileKindOf } from '../file-kind';
import { codeRef, linkRef, proseRefs } from './file-ref';

const everything = (path: string) => path;

describe('the kind of a file', () => {
  it('knows images by extension, ignoring case', () => {
    ['a.png', 'a.JPG', 'a.jpeg', 'a.webp', 'a.gif', 'a.svg'].forEach((name) => expect(fileKindOf(`/x/${name}`)).toBe(FileKind.Image));
  });

  it('leaves the rest as other files', () => {
    expect(fileKindOf('src/a.ts')).toBe(FileKind.Other);
    expect(fileKindOf('/x/a.png.txt')).toBe(FileKind.Other);
  });
});

describe('image paths in the references', () => {
  it('reads an absolute image path in prose', () => {
    expect(proseRefs('saved /tmp/boards-mockup/1-board-switcher.png ok').map((r) => r.ref.path)).toEqual(['/tmp/boards-mockup/1-board-switcher.png']);
  });

  it('reads a relative image path in prose', () => {
    expect(proseRefs('see .feega/shots/a.webp now').map((r) => r.ref.path)).toEqual(['.feega/shots/a.webp']);
  });

  it('reads an absolute path of any other file in prose too', () => {
    expect(proseRefs('open /etc/app/main.ts:4').map((r) => [r.ref.path, r.ref.line])).toEqual([['/etc/app/main.ts', 4]]);
  });

  it('reads an absolute image path in a code span and a link', () => {
    expect(codeRef('/tmp/a/b.png')).toEqual({ path: '/tmp/a/b.png' });
    expect(linkRef('/tmp/a/b.png')).toEqual({ path: '/tmp/a/b.png' });
  });

  it('reads an absolute path of any file in a code span', () => {
    expect(codeRef('/tmp/a/b.ts')).toEqual({ path: '/tmp/a/b.ts' });
  });

  it('refuses a parent segment', () => {
    expect(codeRef('/tmp/../etc/b.png')).toBeNull();
  });
});

describe('the images of a message', () => {
  it('finds them in plain text, code spans and table cells', () => {
    const text = ['one /tmp/a/1.png here', '', 'and `/tmp/a/2.jpg` too', '', '| name | file |', '| --- | --- |', '| x | /tmp/a/3.webp |'].join('\n');

    expect(messageImages(text, everything)).toEqual(['/tmp/a/1.png', '/tmp/a/2.jpg', '/tmp/a/3.webp']);
  });

  it('lists a path once however often it is mentioned', () => {
    expect(messageImages('/tmp/a/1.png and `/tmp/a/1.png` and [x](/tmp/a/1.png)', everything)).toEqual(['/tmp/a/1.png']);
  });

  it('turns an image markdown link with a local path into an image too', () => {
    expect(messageImages('![shot](/tmp/a/1.png)', everything)).toEqual(['/tmp/a/1.png']);
  });

  it('skips paths the host did not confirm and files that are not images', () => {
    expect(messageImages('/tmp/a/1.png and src/a/b.ts', (path) => (path.endsWith('.ts') ? path : null))).toEqual([]);
  });

  it('uses the path the host resolved', () => {
    expect(messageImages('.feega/a.png', () => '.feega/a.png')).toEqual(['.feega/a.png']);
  });
});

describe('a bullet list of code-span image paths', () => {
  const list = ['Screens:', '', '- `/tmp/boards-mockup/1-board-switcher.png`', '- `/tmp/boards-mockup/2-board-empty.png`', '- `/tmp/boards-mockup/3-board-menu.png`'].join('\n');

  it('gives every item to the image grid', () => {
    expect(messageImages(list, everything)).toEqual(['/tmp/boards-mockup/1-board-switcher.png', '/tmp/boards-mockup/2-board-empty.png', '/tmp/boards-mockup/3-board-menu.png']);
  });

  it('draws each item as a chip, not a plain code span', () => {
    const html = markdown(list, everything);

    expect(html.match(/class="file-chip"/g)).toHaveLength(3);
    expect(html).not.toContain('<code>');
  });

  it('chips other files in lists and tables as well', () => {
    expect(markdown('- `/tmp/x/out.log`\n\n| a |\n| - |\n| /tmp/x/b.csv |', everything).match(/class="file-chip"/g)).toHaveLength(2);
  });
});
