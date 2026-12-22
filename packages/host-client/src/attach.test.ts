import { describe, expect, it } from 'vitest';
import { ATTACH_VERSION, AttachKind, Outcome, Resume, seqText } from '../../share-protocol/src/attach';
import type { HostLink, Wire } from './client';
import { Attacher } from './attach';

class FakeLink implements HostLink {
  readonly sent: Wire[] = [];
  private listeners = new Set<(message: Wire) => void>();
  private closers = new Set<() => void>();
  shut = false;

  send(message: Wire): void {
    this.sent.push(message);
  }

  listen(handle: (message: Wire) => void): () => void {
    this.listeners.add(handle);

    return () => void this.listeners.delete(handle);
  }

  closed(handle: () => void): () => void {
    this.closers.add(handle);

    return () => void this.closers.delete(handle);
  }

  close(): void {
    this.shut = true;
  }

  says(message: Wire): void {
    this.listeners.forEach((handle) => handle(message));
  }
}

const ready = (over: Partial<Wire> = {}): Wire => ({ kind: AttachKind.Ready, version: ATTACH_VERSION, session: 's1', mode: Resume.Fresh, seq: 0, ...over });
const status = (seq: number, text: string): Wire => JSON.parse(seqText(seq, JSON.stringify({ kind: 'status', text })));

describe('attaching a link to a host', () => {
  it('sends the hello first and resolves when the host answers', async () => {
    const link = new FakeLink();
    const attacher = new Attacher();
    const attaching = attacher.attach(link, 1000);

    expect(link.sent).toEqual([{ kind: AttachKind.Hello, version: ATTACH_VERSION }]);

    link.says(ready());

    expect((await attaching).outcome).toBe(Outcome.Fresh);
  });

  it('hands the app each message once, with the number gone, even when they arrive in the same tick as the answer', async () => {
    const link = new FakeLink();
    const attaching = new Attacher().attach(link, 1000);
    link.says(ready({ mode: Resume.Events, seq: 2 }));
    link.says(status(1, 'one'));
    link.says(status(2, 'two'));
    link.says(status(2, 'two'));
    const { link: attached } = await attaching;
    const heard: Wire[] = [];

    attached.listen((message) => heard.push(message));
    link.says(status(3, 'three'));

    expect(heard).toEqual([{ kind: 'status', text: 'one' }, { kind: 'status', text: 'two' }, { kind: 'status', text: 'three' }]);
  });

  it('asks for what it missed when it attaches again with the same attacher', async () => {
    const attacher = new Attacher();
    const first = new FakeLink();
    const firstAttaching = attacher.attach(first, 1000);
    first.says(ready());
    const { link } = await firstAttaching;
    link.listen(() => undefined);
    first.says(status(1, 'a'));
    first.says(status(2, 'b'));

    const second = new FakeLink();
    const secondAttaching = attacher.attach(second, 1000);

    expect(second.sent).toEqual([{ kind: AttachKind.Hello, version: ATTACH_VERSION, session: 's1', seq: 2 }]);

    second.says(ready({ mode: Resume.Snapshot, seq: 0, session: 's2' }));

    expect((await secondAttaching).outcome).toBe(Outcome.Rebuild);
  });

  it('says to update the host when it never answers, and closes the link', async () => {
    const link = new FakeLink();

    const result = await new Attacher().attach(link, 20);

    expect(result.outcome).toBe(Outcome.UpdateHost);
    expect(link.shut).toBe(true);
  });

  it('says to update the host when the host refuses a client that is too new for it', async () => {
    const link = new FakeLink();
    const attaching = new Attacher().attach(link, 1000);
    link.says({ kind: AttachKind.Refused, reason: 'update-host', version: ATTACH_VERSION });

    expect((await attaching).outcome).toBe(Outcome.UpdateHost);
    expect(link.shut).toBe(true);
  });

  it('passes what the app sends and the close of the link through', async () => {
    const link = new FakeLink();
    const attaching = new Attacher().attach(link, 1000);
    link.says(ready());
    const { link: attached } = await attaching;
    let closed = 0;

    attached.send({ kind: 'ready' });
    attached.closed(() => (closed += 1));

    expect(link.sent.at(-1)).toEqual({ kind: 'ready' });
    expect(closed).toBe(0);
  });
});
