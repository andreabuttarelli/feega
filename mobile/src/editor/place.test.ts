import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from '../transport/types';
import { lastRouteOf, moveScript, placeBack } from './place';

const made = (chat: string, route: string): Proposal => ({ id: route, chat, route, state: ProposalState.Accepted }) as unknown as Proposal;

describe('opening the editor where the chat last worked', () => {
  it('takes the route of the latest change of that chat', () => {
    expect(lastRouteOf([made('mac|a', '/pricing'), made('mac|b', '/blog'), made('mac|a', '/agents')], 'mac|a')).toBe('/agents');
  });

  it('says nothing when the chat changed no page', () => {
    expect(lastRouteOf([made('mac|b', '/blog')], 'mac|a')).toBeUndefined();
    expect(lastRouteOf([made('mac|a', '')], 'mac|a')).toBeUndefined();
  });

  it('writes the place the way the editor reads it on open', () => {
    const back = placeBack('/agents?tab=1');
    const read = JSON.parse(new URLSearchParams(back).get('back') ?? 'null');

    expect(read).toEqual({ route: '/agents?tab=1', board: null, lost: [] });
  });

  it('writes nothing for no place', () => {
    expect(placeBack(undefined)).toBe('');
    expect(placeBack('not-a-route')).toBe('');
  });
});

describe('moving a kept editor to a new place', () => {
  it('sets the place in the page when the route differs', () => {
    expect(moveScript('/pricing', '/agents')).toContain('location.hash');
    expect(moveScript('/pricing', '/agents')).toContain('agents');
  });

  it('leaves the person where they were for the same route or no route', () => {
    expect(moveScript('/agents', '/agents')).toBeUndefined();
    expect(moveScript('/agents', undefined)).toBeUndefined();
    expect(moveScript(undefined, '/agents')).toContain('location.hash');
  });
});
