import { describe, expect, it } from 'vitest';
import { fileViewOf } from './file-reply';
import { FileShape } from './types';

describe('the answer of the computer about a file', () => {
  it('makes a picture of the base64 it sent', () => {
    const view = fileViewOf({ kind: 'phone-file-data', rid: 'f1', ok: true, path: 'a.png', shape: 'picture', mime: 'image/png', data: 'AAAA', line: 1 });

    expect(view).toEqual({ ok: true, path: 'a.png', shape: FileShape.Picture, mime: 'image/png', data: 'AAAA', line: 1 });
  });

  it('keeps the text of a note, an SVG and code in the same field', () => {
    expect(fileViewOf({ ok: true, path: 'n.md', shape: 'note', mime: 'text/markdown', text: '# hi', line: 1 })).toMatchObject({ shape: FileShape.Note, data: '# hi' });
    expect(fileViewOf({ ok: true, path: 'a.ts', shape: 'text', mime: 'text/plain', text: 'x', line: 40 })).toMatchObject({ shape: FileShape.Text, line: 40 });
  });

  it('carries the reason of a refusal as the computer wrote it', () => {
    expect(fileViewOf({ ok: false, path: '.env', reason: 'That file is private.' })).toEqual({ ok: false, path: '.env', reason: 'That file is private.' });
  });

  it('marks a refusal that says the file is private', () => {
    expect(fileViewOf({ ok: false, path: '.env', reason: 'That file is private.', private: true })).toEqual({ ok: false, path: '.env', reason: 'That file is private.', private: true });
  });

  it('refuses a shape it does not know instead of guessing', () => {
    const view = fileViewOf({ ok: true, path: 'a.x', shape: 'script', mime: 'x', text: 'x', line: 1 });

    expect(view).toMatchObject({ ok: false, path: 'a.x' });
  });

  it('refuses an answer with nothing in it', () => {
    expect(fileViewOf({ ok: true, path: 'a.png', shape: 'picture', mime: 'image/png', line: 1 })).toMatchObject({ ok: false });
  });
});
