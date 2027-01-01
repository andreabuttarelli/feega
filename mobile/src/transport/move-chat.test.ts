import { describe, expect, it } from 'vitest';
import { BRIEF_MAX_CHARS, EARLIER_LINE, briefOf, moveChat } from './move-chat';
import { trailsOf, type TextStore } from './trails';
import { ItemKind, ToolState, type Item } from './types';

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

const deferred = () => {
  let resolve: (value: string) => void = () => undefined;
  const promise = new Promise<string>((done) => {
    resolve = done;
  });

  return { promise, resolve };
};

describe('briefOf', () => {
  it('puts the ask first and excludes tool output, thoughts, and errors', () => {
    const items: Item[] = [
      { kind: ItemKind.User, text: 'First question' },
      { kind: ItemKind.Thought, text: 'secret thought' },
      { kind: ItemKind.Tool, tool: { id: 't1', title: 'run', state: ToolState.Done, kind: 'exec', diffs: [], command: 'ls', parent: null } },
      { kind: ItemKind.Error, text: 'boom' },
      { kind: ItemKind.Agent, text: 'First answer' }
    ];

    const brief = briefOf(items, 'Move this to billing');

    expect(brief).toBe(`Move this to billing\n\n${EARLIER_LINE}\nUser: First question\nAgent: First answer`);
    expect(brief).not.toContain('secret thought');
    expect(brief).not.toContain('boom');
    expect(brief).not.toContain('run');
  });

  it('keeps the newest messages within BRIEF_MAX_CHARS', () => {
    const items: Item[] = Array.from({ length: 40 }, (_, index) => ({
      kind: index % 2 === 0 ? ItemKind.User : ItemKind.Agent,
      text: `m${index} ` + 'x'.repeat(500)
    }));

    const brief = briefOf(items, 'Continue here');

    expect(brief.length).toBeLessThanOrEqual(BRIEF_MAX_CHARS);
    expect(brief.startsWith('Continue here')).toBe(true);
    expect(brief).toContain('m39 ');
    expect(brief).not.toContain('m0 ');
  });
});

describe('moveChat', () => {
  it('adds the new leg only after start resolves', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    const gate = deferred();

    const moving = moveChat({
      trails,
      trail: 'trail-1',
      to: 'two',
      items: [{ kind: ItemKind.User, text: 'Move to two' }],
      start: async () => gate.promise
    });

    await Promise.resolve();
    expect(trails.of('trail-1')?.legs).toEqual([{ chat: 'c1', project: 'one' }]);

    gate.resolve('c2');
    const chat = await moving;

    expect(chat).toBe('c2');
    expect(trails.of('trail-1')?.legs).toEqual([
      { chat: 'c1', project: 'one' },
      { chat: 'c2', project: 'two' }
    ]);
  });

  it('leaves the trail untouched when start rejects', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });

    await expect(
      moveChat({
        trails,
        trail: 'trail-1',
        to: 'two',
        items: [{ kind: ItemKind.User, text: 'Move to two' }],
        start: async () => {
          throw new Error('offline');
        }
      })
    ).rejects.toThrow('offline');

    expect(trails.of('trail-1')?.legs).toEqual([{ chat: 'c1', project: 'one' }]);
  });

  it('waits for the first move of the same trail to finish before starting the second', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    const firstGate = deferred();
    const order: string[] = [];

    const first = moveChat({
      trails,
      trail: 'trail-1',
      to: 'two',
      items: [{ kind: ItemKind.User, text: 'First move' }],
      start: async () => {
        order.push('start-two');
        const id = await firstGate.promise;
        order.push('end-two');

        return id;
      }
    });

    const second = moveChat({
      trails,
      trail: 'trail-1',
      to: 'three',
      items: [{ kind: ItemKind.User, text: 'Second move' }],
      start: async () => {
        order.push('start-three');

        return 'c3';
      }
    });

    await Promise.resolve();
    expect(order).toEqual(['start-two']);

    firstGate.resolve('c2');
    await Promise.all([first, second]);

    expect(order).toEqual(['start-two', 'end-two', 'start-three']);
    expect(trails.of('trail-1')?.legs).toEqual([
      { chat: 'c1', project: 'one' },
      { chat: 'c2', project: 'two' },
      { chat: 'c3', project: 'three' }
    ]);
  });
});
