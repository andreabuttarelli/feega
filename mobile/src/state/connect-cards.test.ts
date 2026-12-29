import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../transport/types';
import { cardsOf } from './connect-cards';

const gmail = [{ label: 'Gmail', toolkit: 'gmail' }];
const task: Item = { kind: ItemKind.User, text: 'set up mail', origin: 'feega', connect: gmail };
const reply: Item = { kind: ItemKind.Agent, text: 'Connect Gmail' };

describe('connect cards on the phone, placed as on the computer', () => {
  it('sits under the task until the agent answers, then under the answer', () => {
    expect([...cardsOf([task]).keys()]).toEqual([task]);
    expect([...cardsOf([task, reply])]).toEqual([[reply, gmail]]);
  });
});
