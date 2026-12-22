import { describe, expect, it } from 'vitest';
import { ArtifactKind, artifactsOf, previewOf, picturesOfChat, kindOfPath, nextIndex, pictureAt, shouldClose, withoutRoot } from './artifacts';

describe('what a reply names', () => {
  it('finds a picture in plain text, in code and in a link', () => {
    const text = 'I made out/logo.svg and `shots/a.png`, see ![x](shots/b.jpg) or [open](docs/c.webp).';

    expect(artifactsOf(text).map((one) => one.path)).toEqual(['out/logo.svg', 'shots/a.png', 'shots/b.jpg', 'docs/c.webp']);
  });

  it('tells pictures from notes from pages', () => {
    const found = artifactsOf('out/a.svg notes/plan.md site/index.html shots/b.png');

    expect(found.map((one) => one.kind)).toEqual([ArtifactKind.Svg, ArtifactKind.Note, ArtifactKind.Page, ArtifactKind.Picture]);
  });

  it('keeps an absolute path as written', () => {
    expect(artifactsOf('Saved /Users/me/app/out/a.png.')).toEqual([{ path: '/Users/me/app/out/a.png', kind: ArtifactKind.Picture }]);
  });

  it('names each file once', () => {
    expect(artifactsOf('a.png then a.png and `a.png`')).toHaveLength(1);
  });

  it('skips web addresses and names inside longer names', () => {
    expect(artifactsOf('see https://example.com/pic.png and http://a.io/x/y.md')).toEqual([]);
    expect(artifactsOf('the file a.png.bak and b.pngx')).toEqual([]);
  });

  it('skips code files, which open as text instead', () => {
    expect(artifactsOf('I changed src/a.ts')).toEqual([]);
  });

  it('stops at twelve', () => {
    const text = Array.from({ length: 20 }, (_, at) => `p${at}.png`).join(' ');

    expect(artifactsOf(text)).toHaveLength(12);
  });
});

describe('the kind of a path', () => {
  it.each([
    ['a.PNG', ArtifactKind.Picture],
    ['a.jpeg', ArtifactKind.Picture],
    ['a.svg', ArtifactKind.Svg],
    ['a.md', ArtifactKind.Note],
    ['a.html', ArtifactKind.Page],
    ['a.ts', ArtifactKind.Other]
  ])('%s is %s', (path, kind) => {
    expect(kindOfPath(path)).toBe(kind);
  });
});

describe('a path as the computer would name it', () => {
  it('drops the project folder from an absolute path', () => {
    expect(withoutRoot('/Users/me/app/out/a.png', '/Users/me/app')).toBe('out/a.png');
    expect(withoutRoot('out/a.png', '/Users/me/app')).toBe('out/a.png');
    expect(withoutRoot('/elsewhere/a.png', '/Users/me/app')).toBe('/elsewhere/a.png');
  });
});

describe('the picture viewer', () => {
  it('moves to the next and the previous and stops at the ends', () => {
    expect(nextIndex(0, 3, 1)).toBe(1);
    expect(nextIndex(2, 3, 1)).toBe(2);
    expect(nextIndex(0, 3, -1)).toBe(0);
    expect(nextIndex(2, 3, -1)).toBe(1);
  });

  it('finds the page a scroll stopped on', () => {
    expect(pictureAt(390, 390, 3)).toBe(1);
    expect(pictureAt(800, 390, 3)).toBe(2);
    expect(pictureAt(5000, 390, 3)).toBe(2);
    expect(pictureAt(-20, 390, 3)).toBe(0);
  });

  it('closes on a long or fast swipe down, not on a short slow one', () => {
    expect(shouldClose(140, 0.1)).toBe(true);
    expect(shouldClose(40, 1.2)).toBe(true);
    expect(shouldClose(40, 0.2)).toBe(false);
    expect(shouldClose(-200, -2)).toBe(false);
  });
});

describe('every picture of a chat', () => {
  it('lists the pictures of all replies once, in order, without notes', () => {
    const all = picturesOfChat(['a.png and n.md', 'b.svg', 'a.png again']);

    expect(all.map((one) => one.path)).toEqual(['a.png', 'b.svg']);
  });
});

describe('the preview of a note', () => {
  it('takes the heading as the title and six lines of the rest without marks', () => {
    const note = '# Plan\n\n- **one**\n- two\n> three\nfour `x`\nfive\nsix\nseven';

    expect(previewOf(note)).toEqual({ title: 'Plan', lines: ['one', 'two', 'three', 'four x', 'five', 'six'] });
  });

  it('has no title when the note starts with text', () => {
    expect(previewOf('hello\nthere')).toEqual({ title: null, lines: ['hello', 'there'] });
  });
});
