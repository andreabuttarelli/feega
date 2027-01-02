import { describe, expect, it } from 'vitest';
import { FACE_COLORS } from './colors';
import { lookForChat } from './feego';
import { identitiesOf, type ChatSeat } from './identity';
import { AGENT_NAMES } from './names';
import { SHAPE_IDS } from './shapes';

const seat = (id: string, createdAt: number, over: Partial<ChatSeat> = {}): ChatSeat => ({ id, createdAt, title: '', ...over });

describe('who is in each chat', () => {
  it('gives every chat the look of its own id, never the project face', () => {
    const seats = [seat('a', 1), seat('b', 2), seat('c', 3)];
    const all = identitiesOf(seats);

    expect(all.get('a')!.face).toEqual(lookForChat('a'));
    expect(all.get('b')!.face).toEqual(lookForChat('b'));
    expect(all.get('c')!.face).toEqual(lookForChat('c'));
    expect(new Set([...all.values()].map((one) => one.name)).size).toBe(3);
  });

  it('gives a chat the same face whatever the other seats are', () => {
    const alone = identitiesOf([seat('b', 2)]).get('b')!.face;
    const withOthers = identitiesOf([seat('a', 1), seat('b', 2), seat('c', 3)]).get('b')!.face;

    expect(alone).toEqual(withOthers);
    expect(alone).toEqual(lookForChat('b'));
  });

  it('keeps both when the first message stores one', () => {
    const before = identitiesOf([seat('a', 1), seat('b', 2)]);
    const after = identitiesOf([seat('a', 1, { title: 'Tidy', ...before.get('a') }), seat('b', 2)]);

    expect(after.get('a')).toEqual(before.get('a'));
    expect(after.get('b')).toEqual(before.get('b'));
  });

  it('gives the first chat of each project a different name', () => {
    const firsts = Array.from({ length: 40 }, (_, at) => identitiesOf([seat(`chat-${at}`, 1)]).get(`chat-${at}`)!.name);

    expect(new Set(firsts).size).toBeGreaterThan(20);
  });

  it('never repeats a name a chat already keeps, and keeps saved faces', () => {
    const kept = identitiesOf([seat('a', 1), seat('b', 2)]).get('b')!;
    const seats = [seat('old', 9, { title: 'Old', ...kept }), seat('a', 1), seat('b', 2)];
    const all = identitiesOf(seats);

    expect(all.get('b')!.name).not.toBe(kept.name);
    expect(all.get('old')!.face).toEqual(kept.face);
    expect(all.get('b')!.face).toEqual(lookForChat('b'));
  });

  it('draws from many different names', () => {
    expect(new Set(AGENT_NAMES).size).toBe(AGENT_NAMES.length);
    expect(AGENT_NAMES.length).toBeGreaterThanOrEqual(120);
  });

  it('pairs every shape with every colour', () => {
    const looks = Array.from({ length: 20_000 }, (_, at) => lookForChat(`chat-${at}`));

    expect(new Set(looks.map((look) => `${look.shape}|${look.color}`)).size).toBe(SHAPE_IDS.length * FACE_COLORS.length);
  });
});
