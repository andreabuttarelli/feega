import { describe, expect, it } from 'vitest';
import { PasteKind } from '../pasted-text';
import { PastedComposer } from './pasted-composer.svelte';

const long = Array.from({ length: 12 }, (_, at) => `line ${at}`).join('\n');

const pasteOf = (text: string, files: File[] = []) => {
  const calls = { prevented: 0 };
  const event = { clipboardData: { files, getData: () => text }, preventDefault: () => calls.prevented++ } as unknown as ClipboardEvent;

  return { event, calls };
};

const keyed = (shiftKey: boolean) => ({ shiftKey }) as KeyboardEvent;

const fresh = () => new PastedComposer({ pasted: [] });

describe('pasting into the message field', () => {
  it('attaches a long text and keeps it out of the field', () => {
    const composer = fresh();
    const { event, calls } = pasteOf(long);

    expect(composer.takes(event)).toBe(true);
    expect(calls.prevented).toBe(1);
    expect(composer.items).toEqual([{ text: long }]);
  });

  it('lets a short text go into the field', () => {
    const composer = fresh();
    const { event, calls } = pasteOf('just a few words');

    expect(composer.takes(event)).toBe(false);
    expect(calls.prevented).toBe(0);
    expect(composer.items).toEqual([]);
  });

  it('leaves a paste with files to the file intake', () => {
    const composer = fresh();

    expect(composer.takes(pasteOf(long, [new File(['x'], 'a.png', { type: 'image/png' })]).event)).toBe(false);
  });

  it('keeps today behaviour while shift is held', () => {
    const composer = fresh();
    composer.track(keyed(true));

    expect(composer.takes(pasteOf(long).event)).toBe(false);

    composer.track(keyed(false));

    expect(composer.takes(pasteOf(long).event)).toBe(true);
  });

  it('holds several and says so when the limit is reached', () => {
    const composer = fresh();
    composer.takes(pasteOf(long).event);
    composer.takes(pasteOf(`${long}\nmore`).event);

    expect(composer.items).toHaveLength(2);

    const huge = pasteOf('x'.repeat(200_000));

    expect(composer.takes(huge.event)).toBe(true);
    expect(composer.items).toHaveLength(2);
    expect(composer.refusal).toContain('100,000');
  });
});

describe('changing what is attached', () => {
  it('removes one and undo brings it back where it was', () => {
    const composer = fresh();
    composer.takes(pasteOf(long).event);
    composer.takes(pasteOf(`${long}\nb`).event);
    composer.remove(0);

    expect(composer.items).toEqual([{ text: `${long}\nb` }]);

    composer.undone('');

    expect(composer.items).toEqual([{ text: long }, { text: `${long}\nb` }]);
  });

  it('puts the text in the message and undo takes it out again', () => {
    const composer = fresh();
    composer.takes(pasteOf(long).event);

    const text = composer.put(0);

    expect(text).toBe(long);
    expect(composer.items).toEqual([]);
    expect(composer.undone(`before\n${text}`)).toBe('before');
    expect(composer.items).toEqual([{ text: long }]);
  });

  it('saves an edit', () => {
    const composer = fresh();
    composer.takes(pasteOf(long).event);
    composer.edit(0, 'new text');

    expect(composer.items).toEqual([{ text: 'new text' }]);
  });

  it('empties after a send', () => {
    const composer = fresh();
    composer.takes(pasteOf(long).event);
    composer.clear();

    expect(composer.items).toEqual([]);
    expect(composer.canUndo).toBe(false);
  });

  it('describes each attachment', () => {
    const composer = fresh();
    composer.takes(pasteOf(long).event);

    expect(composer.summary(0)).toEqual({ first: 'line 0', lines: 12, kind: PasteKind.Text });
  });
});
