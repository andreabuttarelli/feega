import { describe, expect, it } from 'vitest';
import { NOTE_MAX_CHARS, OpKind, apply, noteKey } from './memory-ops';

const none = new Set<string>();
const owned = (...texts: string[]) => new Set(texts.map(noteKey));

describe('remember', () => {
  it('adds a note at the end of the file', () => {
    const out = apply('- first\n', { kind: OpKind.Remember, text: 'second' }, none);

    expect(out).toEqual({ ok: true, file: '- first\n- second\n', wrote: 'second', removed: null });
  });

  it('creates the file content when it was empty', () => {
    const out = apply('', { kind: OpKind.Remember, text: 'first' }, none);

    expect(out).toMatchObject({ ok: true, file: '- first\n' });
  });

  it('keeps everything the user wrote, headings and prose included', () => {
    const file = '# Notes\n\nSome prose.\n- a\n';

    const out = apply(file, { kind: OpKind.Remember, text: 'b' }, none);

    expect(out).toMatchObject({ ok: true, file: '# Notes\n\nSome prose.\n- a\n- b\n' });
  });

  it('writes nothing when the note is already there', () => {
    const out = apply('- first\n', { kind: OpKind.Remember, text: 'first' }, none);

    expect(out).toEqual({ ok: true, file: '- first\n', wrote: null, removed: null });
  });

  it('turns a multi line text into one line', () => {
    const out = apply('', { kind: OpKind.Remember, text: '- one\n  two\n\nthree' }, none);

    expect(out).toMatchObject({ ok: true, wrote: 'one two three' });
  });

  it('refuses an empty note and a note over the limit', () => {
    expect(apply('', { kind: OpKind.Remember, text: '  - ' }, none)).toMatchObject({ ok: false });
    expect(apply('', { kind: OpKind.Remember, text: 'x'.repeat(NOTE_MAX_CHARS + 1) }, none)).toMatchObject({ ok: false });
  });
});

describe('update and forget', () => {
  const file = '- uses 8px spacing\n- ships on Fridays\n- user wrote this\n';
  const mine = owned('uses 8px spacing', 'ships on Fridays');

  it('replaces the one note that matches, ignoring case', () => {
    const out = apply(file, { kind: OpKind.Update, match: 'FRIDAYS', text: 'ships on Thursdays' }, mine);

    expect(out).toEqual({ ok: true, file: '- uses 8px spacing\n- ships on Thursdays\n- user wrote this\n', wrote: 'ships on Thursdays', removed: 'ships on Fridays' });
  });

  it('removes the one note that matches', () => {
    const out = apply(file, { kind: OpKind.Forget, match: '8px' }, mine);

    expect(out).toEqual({ ok: true, file: '- ships on Fridays\n- user wrote this\n', wrote: null, removed: 'uses 8px spacing' });
  });

  it('never touches a note the user wrote or edited', () => {
    const out = apply(file, { kind: OpKind.Forget, match: 'user wrote' }, mine);

    expect(out).toMatchObject({ ok: false });
    expect(JSON.stringify(out)).toMatch(/user/);
  });

  it('refuses a note the user edited after the agent wrote it', () => {
    const edited = '- uses 8px spacing, except in cards\n';

    const out = apply(edited, { kind: OpKind.Update, match: '8px', text: 'uses 4px' }, owned('uses 8px spacing'));

    expect(out).toMatchObject({ ok: false });
  });

  it('refuses when no note matches or several do', () => {
    expect(apply(file, { kind: OpKind.Forget, match: 'nothing like it' }, mine)).toMatchObject({ ok: false });
    expect(apply('- a thing\n- another thing\n', { kind: OpKind.Forget, match: 'thing' }, owned('a thing', 'another thing'))).toMatchObject({ ok: false });
  });

  it('never matches a heading or prose', () => {
    expect(apply('# Spacing rules\n', { kind: OpKind.Forget, match: 'spacing' }, none)).toMatchObject({ ok: false });
  });
});
