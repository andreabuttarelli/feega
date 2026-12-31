import { describe, expect, it } from 'vitest';
import { DEFAULT_FEEGO } from './feego';
import { identitiesOf, type ChatSeat } from './identity';
import { AGENT_NAMES } from './names';

const project = { ...DEFAULT_FEEGO, face: 'happy' };
const seat = (id: string, createdAt: number, over: Partial<ChatSeat> = {}): ChatSeat => ({ id, createdAt, title: '', ...over });
const lookKey = (seats: ChatSeat[], id: string) => `${identitiesOf(seats, project).get(id)!.face.shape}|${identitiesOf(seats, project).get(id)!.face.color}`;

describe('who is in each chat', () => {
  it('gives every blank chat its own face and name, the first of a new project the project face', () => {
    const seats = [seat('a', 1), seat('b', 2), seat('c', 3)];
    const all = [...identitiesOf(seats, project).values()];

    expect(all[0]!.face).toEqual(project);
    expect(new Set(seats.map((one) => lookKey(seats, one.id))).size).toBe(3);
    expect(new Set(all.map((one) => one.name)).size).toBe(3);
  });

  it('keeps both when the first message stores one', () => {
    const before = identitiesOf([seat('a', 1), seat('b', 2)], project);
    const after = identitiesOf([seat('a', 1, { title: 'Tidy', ...before.get('a') }), seat('b', 2)], project);

    expect(after.get('a')).toEqual(before.get('a'));
    expect(after.get('b')).toEqual(before.get('b'));
  });

  it('gives the first chat of each project a different name', () => {
    const firsts = Array.from({ length: 40 }, (_, at) => identitiesOf([seat(`chat-${at}`, 1)], project).get(`chat-${at}`)!.name);

    expect(new Set(firsts).size).toBeGreaterThan(20);
  });

  it('never repeats a face or a name a chat already keeps', () => {
    const kept = identitiesOf([seat('a', 1), seat('b', 2)], project).get('b')!;
    const seats = [seat('old', 9, { title: 'Old', ...kept }), seat('a', 1), seat('b', 2)];
    const all = identitiesOf(seats, project);

    expect(all.get('b')!.name).not.toBe(kept.name);
    expect(lookKey(seats, 'b')).not.toBe(lookKey(seats, 'old'));
  });

  it('draws from many different names', () => {
    expect(new Set(AGENT_NAMES).size).toBe(AGENT_NAMES.length);
    expect(AGENT_NAMES.length).toBeGreaterThanOrEqual(120);
  });
});
