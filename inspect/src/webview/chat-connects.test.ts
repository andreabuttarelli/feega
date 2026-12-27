import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../host/ai/transcript';
import { MessageOrigin } from '../messages';
import { connectsAt } from './chat-activity';

const connect = [{ label: 'Connect Slack', toolkit: 'slack' }];
const other = [{ label: 'Connect Notion', toolkit: 'notion' }];
const agent: Item = { kind: ItemKind.Agent, text: 'done' };
const written: Item = { kind: ItemKind.User, text: 'task', context: null, connect };
const task = (asked = connect): Item => ({ ...written, connect: asked, origin: MessageOrigin.Feega });

describe('connectsAt', () => {
  it('puts the cards of a task under the first reply after it', () => {
    expect([...connectsAt([task(), { kind: ItemKind.Thought, text: 'hm' }, agent, agent])]).toEqual([[2, [connect]]]);
  });

  it('keeps the cards under the task until a reply arrives', () => {
    expect([...connectsAt([agent, task()])]).toEqual([[1, [connect]]]);
  });

  it('keeps the order when two tasks share one reply', () => {
    expect([...connectsAt([task(), task(other), agent])]).toEqual([[2, [connect, other]]]);
  });

  it('shows no cards under a reply to a message a person wrote', () => {
    expect([...connectsAt([written, agent])]).toEqual([]);
  });

  it('reads a long chat once, not once per message', () => {
    const items = Array.from({ length: 400 }, (_, at) => (at % 2 ? agent : task()));
    let reads = 0;
    const counted = new Proxy(items, { get: (all, key, self) => { reads += typeof key === 'string' && /^\d+$/.test(key) ? 1 : 0; return Reflect.get(all, key, self); } });

    connectsAt(counted);

    expect(reads).toBeLessThanOrEqual(items.length * 2);
  });
});
