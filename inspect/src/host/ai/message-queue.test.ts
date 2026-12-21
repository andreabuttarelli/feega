import { describe, expect, it } from 'vitest';
import { edited, enqueue, merged, removed, viewOf, type Queued } from './message-queue';

const entry = (id: string, text: string, rest: Partial<Queued> = {}): Queued => ({ id, text, context: null, images: [], files: [], ...rest });

describe('the message queue', () => {
  it('keeps messages in the order they were sent', () => {
    const queue = enqueue(enqueue([], entry('a', 'first')), entry('b', 'second'));

    expect(queue.map((q) => q.id)).toEqual(['a', 'b']);
  });

  it('merges several messages into one prompt, in order', () => {
    const queue = [entry('a', 'rename the button'), entry('b', 'and make it blue')];

    expect(merged(queue)?.text).toBe('rename the button\n\nand make it blue');
  });

  it('merges nothing from an empty queue', () => {
    expect(merged([])).toBeNull();
  });

  it('carries every image and file, and each selection once', () => {
    const png = { mimeType: 'image/png', data: 'a' };
    const jpg = { mimeType: 'image/jpeg', data: 'b' };
    const queue = [entry('a', 'one', { context: 'sel A', images: [png], files: [{ name: 'x.txt', path: '/x.txt' }] }), entry('b', 'two', { context: 'sel A', images: [jpg] }), entry('c', 'three', { context: 'sel B' })];

    const all = merged(queue)!;

    expect(all.images).toEqual([png, jpg]);
    expect(all.files).toEqual([{ name: 'x.txt', path: '/x.txt' }]);
    expect(all.context).toBe('sel A\n\nsel B');
  });

  it('has no selection when no message brought one', () => {
    expect(merged([entry('a', 'one')])?.context).toBeNull();
  });

  it('keeps the brief of the ask-first answer', () => {
    const queue = [entry('a', 'yes', { brief: 'Fix the footer' }), entry('b', 'also the header')];

    expect(merged(queue)?.brief).toBe('Fix the footer');
  });

  it('edits the text of one message and leaves the rest', () => {
    const queue = [entry('a', 'one'), entry('b', 'two')];

    expect(edited(queue, 'b', 'twice').map((q) => q.text)).toEqual(['one', 'twice']);
  });

  it('drops a message edited down to nothing', () => {
    expect(edited([entry('a', 'one')], 'a', '   ')).toEqual([]);
  });

  it('keeps a message with no text when it still has an image', () => {
    const png = { mimeType: 'image/png', data: 'a' };

    expect(edited([entry('a', 'one', { images: [png] })], 'a', '')).toHaveLength(1);
  });

  it('removes one message', () => {
    expect(removed([entry('a', 'one'), entry('b', 'two')], 'a').map((q) => q.id)).toEqual(['b']);
  });

  it('shows the thread what is queued without the image bytes', () => {
    const png = { mimeType: 'image/png', data: 'a' };

    expect(viewOf([entry('a', 'one', { images: [png], files: [{ name: 'x', path: '/x' }] })], true)).toEqual([{ id: 'a', text: 'one', images: 1, files: 1, atNextStep: true }]);
  });
});
