import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntryOp } from '../../../packages/md-collections/src/types';
import { ToHost, type HostMessage } from '../messages';
import { ANSWER_TIMEOUT_MS, entriesPort } from './entries-port';

afterEach(() => vi.useRealTimers());

function setup() {
  const sent: HostMessage[] = [];
  const bridge = entriesPort({ send: (message) => sent.push(message), encode: async () => 'AAAA', refusal: (file) => (file.size > 10 ? 'Too big' : null) });

  return { sent, ...bridge };
}

describe('entriesPort', () => {
  it('sends a read and resolves with the text the host answers', async () => {
    const { port, sent, answered } = setup();
    const read = port.read('blog/a.md');

    expect(sent).toEqual([{ kind: ToHost.Entry, id: 1, ask: { op: EntryOp.Read, path: 'blog/a.md' } }]);
    answered(1, { ok: true, text: 'hello' });

    expect(await read).toBe('hello');
  });

  it('turns a refusal into an error result', async () => {
    const { port, answered } = setup();
    const saved = port.save('x.md', 'y');
    answered(1, { ok: false, reason: 'This file is not part of a content collection' });

    expect(await saved).toEqual({ ok: false, error: 'This file is not part of a content collection' });
  });

  it('creates and returns the new path', async () => {
    const { port, sent, answered } = setup();
    const made = port.create('blog', 'Hello');
    answered(1, { ok: true, path: 'blog/hello.md', text: '---\n---\n' });

    expect(sent[0]).toMatchObject({ ask: { op: EntryOp.Create, collection: 'blog', title: 'Hello' } });
    expect(await made).toEqual({ ok: true, path: 'blog/hello.md', text: '---\n---\n' });
  });

  it('pushes the list to every watcher and asks the host to refresh', () => {
    const { port, sent, listed } = setup();
    const heard: number[] = [];
    const stop = port.watch((list) => heard.push(list.length));
    port.refresh();
    listed([]);
    stop();
    listed([]);

    expect(sent).toEqual([{ kind: ToHost.CollectionsList }]);
    expect(heard).toEqual([0]);
  });

  it('uploads an image as base64 and does not send a refused one', async () => {
    const { port, sent, answered } = setup();
    const url = port.upload!(new File(['x'], 'a.png'));
    await Promise.resolve();
    await Promise.resolve();
    answered(1, { ok: true, url: '/a.png' });

    expect(await url).toBe('/a.png');
    expect(sent[0]).toMatchObject({ ask: { op: EntryOp.Upload, name: 'a.png', data: 'AAAA' } });
    expect(await port.upload!(new File(['x'.repeat(20)], 'b.png'))).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('stops waiting for a host that never answers', async () => {
    vi.useFakeTimers();
    const { port, answered } = setup();
    const read = port.read('blog/a.md');
    const failed = expect(read).rejects.toThrow('The editor did not answer');
    await vi.advanceTimersByTimeAsync(ANSWER_TIMEOUT_MS + 1);
    await failed;

    answered(1, { ok: true, text: 'late' });
  });

  it('asks the host for the thumbnail of a project image', async () => {
    const { port, sent, answered } = setup();
    const shown = port.image!('/images/a.webp');
    answered(1, { ok: true, url: 'data:image/webp;base64,AAAA' });

    expect(sent[0]).toMatchObject({ ask: { op: EntryOp.Image, src: '/images/a.webp' } });
    expect(await shown).toBe('data:image/webp;base64,AAAA');
  });

  it('returns nothing for an image the host does not have', async () => {
    const { port, answered } = setup();
    const shown = port.image!('/gone.png');
    answered(1, { ok: false, reason: 'This image is not in the project' });

    expect(await shown).toBeNull();
  });
});
