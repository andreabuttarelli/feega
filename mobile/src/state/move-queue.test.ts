import { describe, expect, it } from 'vitest';
import { trailsOf, type TextStore } from '../transport/trails';
import { ItemKind, type Item } from '../transport/types';
import { failLine, MovePhase, moveRunner, type MoveState } from './move-queue';

const memoryStore = (): TextStore => {
  let held: string | null = null;

  return {
    async load() {
      return held;
    },
    async save(text: string) {
      held = text;
    }
  };
};

const EARLIER: Item[] = [{ kind: ItemKind.User, text: 'hello' }];

const rig = async (refuses: string[] = []) => {
  const trails = trailsOf(memoryStore());
  await trails.begin('trail-1', { chat: 'c1', project: 'site' });
  const started: string[] = [];
  const sent: string[] = [];
  const back: string[] = [];
  const states: MoveState[] = [];
  let open: (chat: string) => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const opening = new Promise<string>((resolve, reject) => ((open = resolve), (fail = reject)));

  const runner = moveRunner<{ text: string }>({
    trails,
    trail: 'trail-1',
    start: (project, text) => {
      started.push(`${project}:${text.split('\n')[0]}`);

      return opening;
    },
    send: async (chat, { text }) => {
      if (refuses.includes(text)) {
        throw new Error('offline');
      }

      sent.push(`${chat}:${text}`);
    },
    onChange: (state) => states.push(state),
    onUnsent: (messages) => back.push(...messages.map((one) => one.text))
  });

  return { trails, runner, started, sent, back, states, open: (chat: string) => open(chat), fail: () => fail(new Error('offline')) };
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('moveRunner', () => {
  it('starts nothing when a project is only chosen', async () => {
    const { runner, started, sent, states } = await rig();

    runner.choose('site', 'shop');
    await settled();

    expect(started).toEqual([]);
    expect(sent).toEqual([]);
    expect(states.at(-1)).toMatchObject({ phase: MovePhase.Chosen, target: 'shop' });
  });

  it('stays where it is when the person picks the first project again', async () => {
    const { runner, started, sent } = await rig();

    runner.choose('site', 'shop');
    runner.choose('site', 'site');
    await runner.holdOrSend({ text: 'stay' }, EARLIER);

    expect(started).toEqual([]);
    expect(sent).toEqual(['c1:stay']);
  });

  it('opens the chosen project with the next message and sends the later ones after it, once and in order', async () => {
    const { runner, started, sent, states, open, trails } = await rig();

    runner.choose('site', 'shop');
    expect(runner.holdOrSend({ text: 'first' }, EARLIER)).toBeNull();
    expect(runner.holdOrSend({ text: 'second' }, EARLIER)).toBeNull();
    expect(runner.holdOrSend({ text: 'third' }, EARLIER)).toBeNull();
    expect(sent).toEqual([]);

    open('c2');
    await settled();

    expect(started).toEqual(['shop:first']);
    expect(sent).toEqual(['c2:second', 'c2:third']);
    expect(trails.of('trail-1')?.legs.at(-1)).toEqual({ chat: 'c2', project: 'shop' });
    expect(states.at(-1)?.phase).toBe(MovePhase.Idle);
  });

  it('gives every message back and sends none to the old project when the new one does not open', async () => {
    const { runner, sent, back, states, fail, trails } = await rig();

    runner.choose('site', 'shop');
    runner.holdOrSend({ text: 'first' }, EARLIER);
    runner.holdOrSend({ text: 'second' }, EARLIER);
    fail();
    await settled();

    expect(sent).toEqual([]);
    expect(back).toEqual(['first', 'second']);
    expect(states.at(-1)).toEqual({ phase: MovePhase.Failed, target: 'shop', from: 'site', failure: failLine('shop', 'site') });
    expect(trails.of('trail-1')?.legs).toEqual([{ chat: 'c1', project: 'site' }]);
  });

  it('still sends the next message when one of them does not go, and gives that one back', async () => {
    const { runner, sent, back, open } = await rig(['second']);

    runner.choose('site', 'shop');
    runner.holdOrSend({ text: 'first' }, EARLIER);
    runner.holdOrSend({ text: 'second' }, EARLIER);
    runner.holdOrSend({ text: 'third' }, EARLIER);
    open('c2');
    await settled();

    expect(back).toEqual(['second']);
    expect(sent).toEqual(['c2:third']);
  });
});
