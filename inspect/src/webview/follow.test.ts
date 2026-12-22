import { describe, expect, it } from 'vitest';
import { Place } from '../agents/agent-place-kind';
import { Following, NOBODY, declined, ended, followed, pointed, taken, visited, type Seen } from './follow';

const at = (agent: string, place: Place): Seen => ({ agent, place, point: { agent, place } });

const ELSEWHERE = false;
const HERE = true;

describe('following an agent', () => {
  it('asks once when the agent works somewhere else, and does not move the view', () => {
    const { state, go } = pointed(NOBODY, at('designer', Place.Board), ELSEWHERE);

    expect(state).toMatchObject({ mode: Following.Asked, agent: 'designer', news: [Place.Board] });
    expect(go).toBeNull();
  });

  it('asks nothing when the agent works where the person is', () => {
    expect(pointed(NOBODY, at('designer', Place.Flows), HERE).state.mode).toBe(Following.Off);
  });

  it('moves with the agent only after a yes', () => {
    const waiting = pointed(NOBODY, at('designer', Place.Board), ELSEWHERE).state;
    const yes = followed(waiting, 'designer');

    expect(yes.go?.place).toBe(Place.Board);
    expect(pointed(yes.state, at('designer', Place.Data), ELSEWHERE).go?.place).toBe(Place.Data);
  });

  it('leaves the view alone after a no and marks the news', () => {
    const no = declined(pointed(NOBODY, at('designer', Place.Board), ELSEWHERE).state);
    const { state, go } = pointed(no, at('designer', Place.Data), ELSEWHERE);

    expect(go).toBeNull();
    expect(state).toMatchObject({ mode: Following.Declined, news: [Place.Board, Place.Data] });
    expect(visited(state, [Place.Board]).news).toEqual([Place.Data]);
  });

  it('gives control back the moment the person moves, until they follow again', () => {
    const paused = taken(followed(NOBODY, 'designer').state);
    const { state, go } = pointed(paused, at('designer', Place.Data), ELSEWHERE);

    expect(go).toBeNull();
    expect(followed(state, 'designer').go?.place).toBe(Place.Data);
  });

  it('follows one agent at a time', () => {
    const { state, go } = pointed(followed(NOBODY, 'designer').state, at('developer', Place.Data), ELSEWHERE);

    expect(go).toBeNull();
    expect(state.agent).toBe('designer');
  });

  it('forgets the yes when that work ends', () => {
    const over = ended(followed(NOBODY, 'designer').state, 'designer');

    expect(over.mode).toBe(Following.Off);
    expect(pointed(over, at('designer', Place.Data), ELSEWHERE).go).toBeNull();
  });
});
