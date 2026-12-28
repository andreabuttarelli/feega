import { describe, expect, it } from 'vitest';
import { HostTransport, type HostLink } from './host';
import { ProposalState, Verdict, type DirectionSet } from './types';

const fakeLink = () => {
  const sent: any[] = [];
  const handlers = new Set<(message: any) => void>();
  const closers = new Set<() => void>();
  const link: HostLink = {
    send: (message) => void sent.push(message),
    listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
    closed: (handle) => (closers.add(handle), () => void closers.delete(handle))
  };

  return { link, sent, hear: (message: unknown) => [...handlers].forEach((handle) => handle(message)), drop: () => [...closers].forEach((handle) => handle()) };
};

const row = (id: string, over: object = {}) => ({ id, agent: 'designer', project: 'app', route: '/', line: `Change ${id}`, variant: id, signal: { kind: 'chat-edit', fingerprint: id }, state: 'ready', at: `2026-12-28T10:00:0${id.at(-1)}.000Z`, chat: 'c1', ...over });

const listed = (ready: object[], decided: object[] = [], over: object = {}) => ({ kind: 'proposals', proposals: ready, overview: { shape: {}, decided }, ...over });

describe('the changes of one chat', () => {
  it('gathers the directions of one request, and leaves the other chats out', () => {
    const { link, sent, hear } = fakeLink();
    const seen: DirectionSet[][] = [];
    new HostTransport(link).reviews('c1', (sets) => seen.push(sets));
    hear(listed([row('p1'), row('p3', { ask: 'a1', name: 'Bold' }), row('p4', { chat: 'c2' })], [row('p2', { ask: 'a1', name: 'Calm', state: 'accepted' })]));

    expect(sent).toEqual([{ kind: 'proposals-list' }]);
    expect(seen.at(-1)!.map((set) => set.directions.map((one) => [one.id, one.name, one.state]))).toEqual([
      [['p1', 'Change p1', ProposalState.Ready]],
      [
        ['p2', 'Calm', ProposalState.Accepted],
        ['p3', 'Bold', ProposalState.Ready]
      ]
    ]);
  });
});

describe('a decision that does not go through', () => {
  it('fails at once when the computer does not let the phone decide', async () => {
    const { link, hear } = fakeLink();
    const accepted = new HostTransport(link).decide('p1', Verdict.Accept);
    hear({ kind: 'message-refused', of: 'proposal-accept' });

    await expect(accepted).rejects.toThrow();
  });

  it('fails at once when the connection drops', async () => {
    const { link, drop } = fakeLink();
    const accepted = new HostTransport(link).decide('p1', Verdict.Accept);
    drop();

    await expect(accepted).rejects.toThrow();
  });
});

describe('undoing a decision', () => {
  it('is done when the proposal waits again', async () => {
    const { link, sent, hear } = fakeLink();
    let done = false;
    const undone = new HostTransport(link).undo('p1').then(() => (done = true));
    hear(listed([], [row('p1', { state: 'accepted' })]));
    await Promise.resolve();

    expect(done).toBe(false);

    hear(listed([row('p1')]));
    await undone;

    expect(sent).toEqual([{ kind: 'proposal-undo', id: 'p1' }]);
  });

  it('fails with the reason of the computer', async () => {
    const { link, hear } = fakeLink();
    const undone = new HostTransport(link).undo('p1');
    hear(listed([], [row('p1', { state: 'accepted' })], { refused: 'src/a.ts changed since. Nothing was put back.' }));

    await expect(undone).rejects.toThrow('src/a.ts changed since. Nothing was put back.');
  });
});

describe('going back to a version', () => {
  it('fails when the computer could not go back', async () => {
    const { link, hear } = fakeLink();
    const back = new HostTransport(link).restore('c1', 'refs/feega/checkpoints/1-a');
    hear({ kind: 'checkpoint-back', ok: false, text: 'That checkpoint is gone.', undo: null });

    await expect(back).rejects.toThrow('That checkpoint is gone.');
  });
});

describe('answering a comment', () => {
  const COMMENT = { id: 'k1', authorName: 'Vera', body: 'Tighter', selector: 'h1', sourceFile: 'src/a.ts', sourceLine: 1, sourceCol: 2, parentId: null, createdAt: '2026-12-28T10:00:00.000Z', resolvedAt: null };

  it('sends the answer on the place of the comment and waits until it is there', async () => {
    const { link, sent, hear } = fakeLink();
    const transport = new HostTransport(link);
    const listing = transport.comments('c1');
    hear({ kind: 'comments', enabled: true, comments: [COMMENT] });
    const [comment] = (await listing).comments;
    const answered = transport.answerComment('c1', comment, 'Done');
    hear({ kind: 'comments', enabled: true, comments: [COMMENT] });
    hear({ kind: 'comments', enabled: true, comments: [COMMENT, { ...COMMENT, id: 'k2', body: 'Done', parentId: 'k1' }] });

    expect((await answered).comments.map((one) => one.id)).toEqual(['k1', 'k2']);
    expect(sent.at(-1)).toEqual({ kind: 'comment-add', draft: { body: 'Done', parentId: 'k1', selector: 'h1', sourceFile: 'src/a.ts', sourceLine: 1, sourceCol: 2 } });
  });

  it('fails when the computer could not send it', async () => {
    const { link, hear } = fakeLink();
    const transport = new HostTransport(link);
    const listing = transport.comments('c1');
    hear({ kind: 'comments', enabled: true, comments: [COMMENT] });
    const answered = transport.answerComment('c1', (await listing).comments[0], 'Done');
    hear({ kind: 'comments', enabled: true, comments: [COMMENT], error: 'No network' });

    await expect(answered).rejects.toThrow('No network');
  });
});
