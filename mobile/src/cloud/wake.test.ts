import { describe, expect, it } from 'vitest';
import { Result, type Outcome } from './open';
import { Phase, startInCloud, wakeOf, type WakeStore, type Waiting } from './wake';

const message = (mid: string, chat: string | null = null): Waiting => ({ mid, text: mid, chat, at: 1 });
const READY: Outcome = { result: Result.Ready, sid: 's' };

const memory = (): WakeStore & { text: string | null } => {
  const store = { text: null as string | null, load: async () => store.text, save: async (text: string) => void (store.text = text) };

  return store;
};

const rig = (outcome: () => Promise<Outcome> = async () => READY, store = memory()) => {
  const opened: string[] = [];
  const delivered: Waiting[] = [];
  const wake = wakeOf({
    store,
    open: (project) => (opened.push(project), outcome()),
    enter: async () => undefined,
    deliver: async (_project, one) => (delivered.push(one), one.chat ?? 'cloud-p1|c1')
  });

  return { wake, opened, delivered, store };
};

describe('a project that says it is ready before it answers', () => {
  it('keeps knocking and delivers without asking the person to try again', async () => {
    let knocks = 0;
    const delivered: string[] = [];
    const wake = wakeOf({
      store: memory(),
      open: async () => READY,
      enter: async () => {
        knocks++;
        if (knocks < 3) {
          throw new Error('Could not reach the computer.');
        }
      },
      deliver: async (_project, one) => (delivered.push(one.mid), 'cloud-p1|c1'),
      pause: async () => undefined
    });

    await wake.send('p1', message('a'));

    expect(delivered).toEqual(['a']);
    expect(wake.of('p1')).toMatchObject({ phase: Phase.Idle, waiting: [] });
  });

  it('gives up in words that do not name a computer', async () => {
    const wake = wakeOf({ store: memory(), open: async () => READY, enter: async () => Promise.reject(new Error('Could not reach the computer.')), deliver: async () => 'x', pause: async () => undefined });

    await wake.send('p1', message('a'));

    expect(wake.of('p1')).toMatchObject({ phase: Phase.Refused, line: 'Could not send yet. Try again.', waiting: [{ mid: 'a' }] });
  });
});

describe('a message to a project that is off', () => {
  it('starts it once for two quick sends, and delivers both in order', async () => {
    const { wake, opened, delivered } = rig();

    await Promise.all([wake.send('p1', message('a')), wake.send('p1', message('b'))]);

    expect(opened).toEqual(['p1']);
    expect(delivered.map((one) => one.mid)).toEqual(['a', 'b']);
    expect(wake.of('p1')).toMatchObject({ phase: Phase.Idle, waiting: [] });
  });

  it('keeps a second new message in the chat the first one made', async () => {
    const { wake, delivered } = rig();

    await Promise.all([wake.send('p1', message('a')), wake.send('p1', message('b'))]);

    expect(delivered[1].chat).toBe('cloud-p1|c1');
    expect(wake.sentAs('p1')).toBe('cloud-p1|c1');
  });

  it('starts another chat after the first one has opened', async () => {
    const { wake, delivered } = rig();

    await wake.send('p1', message('a'));
    wake.settle('p1');
    await wake.send('p1', message('b'));

    expect(delivered.map((one) => one.chat)).toEqual([null, null]);
  });

  it('keeps messages still waiting with the chat that has just opened', async () => {
    const { wake, delivered } = rig();
    let settled = false;
    wake.watch(() => {
      if (!settled && wake.sentAs('p1')) {
        settled = true;
        wake.settle('p1');
      }
    });

    await Promise.all([wake.send('p1', message('a')), wake.send('p1', message('b'))]);

    expect(wake.sentAs('p1')).toBeUndefined();
    expect(delivered.map((one) => one.chat)).toEqual([null, 'cloud-p1|c1']);
  });

  it('keeps the message and says why when it is refused, and tries again only when asked', async () => {
    const { wake, opened, delivered } = rig(async () => ({ result: Result.NeedsPlan, line: '' }));

    await wake.send('p1', message('a'));
    await wake.load();

    expect(wake.of('p1')).toMatchObject({ phase: Phase.Refused, result: Result.NeedsPlan, waiting: [{ mid: 'a' }] });
    expect(opened).toHaveLength(1);
    expect(delivered).toEqual([]);

    await wake.retry('p1');

    expect(opened).toHaveLength(2);
  });

  it('never shows words about machines', async () => {
    const { wake } = rig(async () => ({ result: Result.Failed, line: 'The machine could not start. Try again in a moment.' }));

    await wake.send('p1', message('a'));

    expect(wake.of('p1').line).toBe('Could not send yet. Try again.');
  });

  it('still has the message after the app was closed, and starts nothing by itself', async () => {
    const before = rig(() => new Promise<Outcome>(() => undefined));
    void before.wake.send('p1', message('a'));
    await new Promise((resolve) => setTimeout(resolve));

    const after = rig(undefined, before.store);
    await after.wake.load();

    expect(after.wake.of('p1')).toMatchObject({ phase: Phase.Idle, waiting: [{ mid: 'a' }] });
    expect(after.opened).toEqual([]);
  });

  it('keeps what was not delivered when the link drops', async () => {
    const store = memory();
    let down = true;
    const wake = wakeOf({ store, open: async () => READY, enter: async () => undefined, deliver: async () => (down ? Promise.reject(new Error('lost')) : 'cloud-p1|c1') });

    await wake.send('p1', message('a'));

    expect(wake.of('p1')).toMatchObject({ phase: Phase.Refused, waiting: [{ mid: 'a' }] });
    down = false;
    await wake.retry('p1');
    expect(wake.of('p1').waiting).toEqual([]);
  });
});

describe('a new chat in Cloud', () => {
  it('runs on Feega, the only agent there', async () => {
    const asked: unknown[] = [];

    await startInCloud({ start: async (text, target, attach) => (asked.push([text, target, attach?.mid]), 'c1') }, 'hi', 'm1');

    expect(asked).toEqual([['hi', { provider: 'feega' }, 'm1']]);
  });
});
