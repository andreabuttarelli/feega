import { describe, expect, it } from 'vitest';
import { trailsOf, type TextStore } from '../transport/trails';
import { ItemKind } from '../transport/types';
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

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason?: unknown) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });

  return { promise, resolve, reject };
};

describe('moveRunner', () => {
  it('sends messages queued during a move to the new project once, in order', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'site' });
    const gate = deferred<string>();
    const sent: string[] = [];
    const states: MoveState[] = [];

    const runner = moveRunner<string>({
      trails,
      trail: 'trail-1',
      start: async () => gate.promise,
      send: async (chat, text) => {
        sent.push(`${chat}:${text}`);
      },
      onChange: (state) => states.push(state),
      onUnsent: () => undefined
    });

    const moving = runner.move('site', 'shop', [{ kind: ItemKind.User, text: 'hello' }]);

    expect(runner.isMoving()).toBe(true);
    expect(runner.holdOrSend('first')).toBeNull();
    expect(runner.holdOrSend('second')).toBeNull();
    expect(sent).toEqual([]);

    gate.resolve('c2');
    const created = await moving;

    expect(created).toBe('c2');
    expect(sent).toEqual(['c2:first', 'c2:second']);
    expect(states[0].phase).toBe(MovePhase.Opening);
    expect(states.at(-1)?.phase).toBe(MovePhase.Idle);
  });

  it('sends queued messages to the old project once when the move fails', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'site' });
    const gate = deferred<string>();
    const sent: string[] = [];
    const states: MoveState[] = [];

    const runner = moveRunner<string>({
      trails,
      trail: 'trail-1',
      start: async () => gate.promise,
      send: async (chat, text) => {
        sent.push(`${chat}:${text}`);
      },
      onChange: (state) => states.push(state),
      onUnsent: () => undefined
    });

    const moving = runner.move('site', 'shop', [{ kind: ItemKind.User, text: 'hello' }]);

    expect(runner.holdOrSend('still-here')).toBeNull();

    gate.reject(new Error('offline'));
    const created = await moving;

    expect(created).toBeNull();
    expect(sent).toEqual(['c1:still-here']);
    expect(states.at(-1)).toEqual({
      phase: MovePhase.Failed,
      target: 'shop',
      from: 'site',
      failure: failLine('shop', 'site')
    });
    expect(trails.of('trail-1')?.legs).toEqual([{ chat: 'c1', project: 'site' }]);
  });

  it('still sends the next message when one of them does not go, and gives that one back', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'site' });
    const gate = deferred<string>();
    const sent: string[] = [];
    const back: string[] = [];
    const states: MoveState[] = [];

    const runner = moveRunner<string>({
      trails,
      trail: 'trail-1',
      start: async () => gate.promise,
      send: async (_chat, text) => {
        if (text === 'first') {
          throw new Error('offline');
        }

        sent.push(text);
      },
      onChange: (state) => states.push(state),
      onUnsent: (text) => back.push(text)
    });

    const moving = runner.move('site', 'shop', []);
    runner.holdOrSend('first');
    runner.holdOrSend('second');
    gate.resolve('c2');
    await moving;

    expect(back).toEqual(['first']);
    expect(sent).toEqual(['second']);
    expect(states.at(-1)?.phase).toBe(MovePhase.Idle);
  });
});
