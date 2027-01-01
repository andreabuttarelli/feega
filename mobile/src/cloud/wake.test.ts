import { describe, expect, it } from 'vitest';
import { Result, type Outcome } from './open';
import { Phase, startInCloud, startsIn, wakeOf, type WakeStore, type Waiting } from './wake';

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
  it('runs on Feega by default', async () => {
    const asked: unknown[] = [];

    await startInCloud({ start: async (text, target, attach) => (asked.push([text, target, attach?.mid]), 'c1') }, 'hi', 'm1');

    expect(asked).toEqual([['hi', { provider: 'feega' }, 'm1']]);
  });

  it('adopts a saved waiting message with an old agent as Feega', async () => {
    const store = memory();
    store.text = JSON.stringify({ p1: [{ mid: 'old', text: 'hi', chat: null, at: 1, agent: 'claude', reply: 'saved-reply' }] });
    const adopted: Waiting[][] = [];
    const delivered: Waiting[] = [];
    const wake = wakeOf({
      store,
      open: async () => READY,
      enter: async () => undefined,
      adopt: async (_project, messages) => {
        adopted.push(messages);

        return 'cloud-p1|c1';
      },
      deliver: async (_project, one) => {
        delivered.push(one);

        return 'cloud-p1|c2';
      }
    });

    await wake.load();
    await wake.retry('p1');

    expect(adopted).toHaveLength(1);
    expect(adopted[0]).toMatchObject([{ mid: 'old', reply: 'saved-reply' }]);
    expect(delivered).toEqual([]);
    expect(wake.of('p1').waiting).toEqual([]);
  });
});

describe('warming the space and direct replies', () => {
  it('shares the running flight between warm and send', async () => {
    let finishOpen!: (outcome: Outcome) => void;
    const opened: string[] = [];
    const delivered: string[] = [];
    const wake = wakeOf({
      store: memory(),
      open: (project) => {
        opened.push(project);

        return new Promise<Outcome>((resolve) => {
          finishOpen = resolve;
        });
      },
      enter: async () => undefined,
      deliver: async (_project, one) => (delivered.push(one.mid), 'cloud-p1|c1')
    });

    const warming = wake.warm('p1');
    await new Promise((resolve) => setTimeout(resolve));
    const sending = wake.send('p1', message('a'));
    await new Promise((resolve) => setTimeout(resolve));
    finishOpen(READY);
    await Promise.all([warming, sending]);

    expect(opened).toEqual(['p1']);
    expect(delivered).toEqual(['a']);
    expect(wake.of('p1')).toMatchObject({ phase: Phase.Idle, waiting: [] });
  });

  it('stays silent when warm fails with nothing waiting', async () => {
    const wake = wakeOf({
      store: memory(),
      open: async () => ({ result: Result.Failed, line: 'down' }),
      enter: async () => undefined,
      deliver: async () => 'cloud-p1|c1'
    });

    await wake.warm('p1');

    expect(wake.of('p1')).toEqual({ phase: Phase.Idle, line: '', waiting: [] });
  });

  it('waits for a direct reply before delivering and groups leading replies into adopt', async () => {
    const adopted: Waiting[][] = [];
    const delivered: Waiting[] = [];
    let replyA!: (text: string | null) => void;
    let replyB!: (text: string | null) => void;
    const wake = wakeOf({
      store: memory(),
      open: async () => READY,
      enter: async () => undefined,
      adopt: async (_project, messages) => {
        adopted.push(messages);

        return 'cloud-p1|c1';
      },
      deliver: async (_project, one) => {
        delivered.push(one);

        return one.chat ?? 'cloud-p1|c2';
      }
    });

    const ansA = new Promise<string | null>((resolve) => {
      replyA = resolve;
    });
    const ansB = new Promise<string | null>((resolve) => {
      replyB = resolve;
    });

    const sending = Promise.all([
      wake.send('p1', message('a'), ansA),
      wake.send('p1', message('b'), ansB),
      wake.send('p1', message('c'))
    ]);
    await new Promise((resolve) => setTimeout(resolve));
    expect(adopted).toEqual([]);
    expect(delivered).toEqual([]);

    replyA('reply-a');
    await new Promise((resolve) => setTimeout(resolve));
    expect(adopted).toEqual([]);

    replyB('reply-b');
    await sending;

    expect(adopted).toHaveLength(1);
    expect(adopted[0].map((one) => [one.mid, one.reply])).toEqual([
      ['a', 'reply-a'],
      ['b', 'reply-b']
    ]);
    expect(delivered.map((one) => [one.mid, one.chat])).toEqual([['c', 'cloud-p1|c1']]);
    expect(wake.of('p1').waiting).toEqual([]);
  });

  it('reloads a saved reply from the store and adopts without re-answering', async () => {
    const before = rig(() => new Promise<Outcome>(() => undefined));
    void before.wake.send('p1', message('a'), Promise.resolve('saved-reply'));
    await new Promise((resolve) => setTimeout(resolve));

    const adopted: Waiting[][] = [];
    const delivered: Waiting[] = [];
    const after = wakeOf({
      store: before.store,
      open: async () => READY,
      enter: async () => undefined,
      adopt: async (_project, messages) => {
        adopted.push(messages);

        return 'cloud-p1|c1';
      },
      deliver: async (_project, one) => {
        delivered.push(one);

        return 'cloud-p1|c1';
      }
    });

    await after.load();
    expect(after.of('p1').waiting).toMatchObject([{ mid: 'a', reply: 'saved-reply' }]);

    await after.retry('p1');
    expect(adopted).toHaveLength(1);
    expect(adopted[0]).toMatchObject([{ mid: 'a', reply: 'saved-reply' }]);
    expect(delivered).toEqual([]);
    expect(after.of('p1').waiting).toEqual([]);
  });

  it('keeps everything waiting when adopt fails', async () => {
    let fail = true;
    const wake = wakeOf({
      store: memory(),
      open: async () => READY,
      enter: async () => undefined,
      adopt: async () => {
        if (fail) {
          throw new Error('adopt failed');
        }

        return 'cloud-p1|c1';
      },
      deliver: async () => 'cloud-p1|c1'
    });

    await wake.send('p1', message('a'), Promise.resolve('reply-a'));
    expect(wake.of('p1')).toMatchObject({ phase: Phase.Refused, waiting: [{ mid: 'a', reply: 'reply-a' }] });

    fail = false;
    await wake.retry('p1');
    expect(wake.of('p1')).toMatchObject({ phase: Phase.Idle, waiting: [] });
  });

  it('groups consecutive answered messages of the same existing chat and passes chat to adopt', async () => {
    const calls: string[] = [];
    const wake = wakeOf({
      store: memory(),
      open: async () => READY,
      enter: async () => undefined,
      adopt: async (_project, messages, chat) => {
        calls.push(`adopt:${chat ?? 'new'}:${messages.map((one) => one.mid).join(',')}`);

        return chat ?? 'cloud-p1|c-new';
      },
      deliver: async (_project, one) => {
        calls.push(`deliver:${one.chat ?? 'new'}:${one.mid}`);

        return one.chat ?? 'cloud-p1|c-new';
      }
    });

    await Promise.all([
      wake.send('p1', message('a', 'cloud-p1|c1'), Promise.resolve('ra')),
      wake.send('p1', message('b', 'cloud-p1|c1'), Promise.resolve('rb')),
      wake.send('p1', message('c', 'cloud-p1|c1')),
      wake.send('p1', message('d', 'cloud-p1|c2'), Promise.resolve('rd')),
      wake.send('p1', message('e', null), Promise.resolve('re'))
    ]);

    expect(calls).toEqual([
      'adopt:cloud-p1|c1:a,b',
      'deliver:cloud-p1|c1:c',
      'adopt:cloud-p1|c2:d',
      'adopt:new:e'
    ]);
    expect(wake.of('p1').waiting).toEqual([]);
  });
});

describe('a new chat that is still leaving for the Cloud', () => {
  it('belongs there until its chat is opened', async () => {
    let arrive = (_outcome: Outcome) => undefined as void;
    const { wake } = rig(() => new Promise<Outcome>((done) => (arrive = done)));

    expect(startsIn(wake, 'p1')).toBe(false);

    const going = wake.send('p1', message('a'));
    await new Promise((done) => setTimeout(done));
    expect(startsIn(wake, 'p1')).toBe(true);

    arrive(READY);
    await going;
    expect(startsIn(wake, 'p1')).toBe(true);

    wake.settle('p1');
    expect(startsIn(wake, 'p1')).toBe(false);
  });

  it('adds a late answer to the chat just made, without asking again', async () => {
    const calls: string[] = [];
    let late: Promise<void> | undefined;
    const wake = wakeOf({
      store: memory(),
      open: async () => READY,
      enter: async () => undefined,
      adopt: async (_project, messages, chat) => {
        calls.push(`adopt:${chat ?? 'new'}:${messages.map((one) => one.mid).join(',')}`);
        late ??= wake.send('p1', message('b', null), Promise.resolve('rb'));
        await new Promise((resolve) => setTimeout(resolve));

        return chat ?? 'cloud-p1|c-new';
      },
      deliver: async (_project, one) => {
        calls.push(`deliver:${one.mid}`);

        return 'cloud-p1|c-new';
      }
    });

    await wake.send('p1', message('a', null), Promise.resolve('ra'));
    await late;

    expect(calls).toEqual(['adopt:new:a', 'adopt:cloud-p1|c-new:b']);
  });
});
