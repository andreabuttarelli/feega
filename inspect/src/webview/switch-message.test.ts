import { describe, expect, it } from 'vitest';
import { switchLook, switchMessage } from './switch-message';

const runs = [{ id: 'r1', agent: 'OpenCode', chat: 'c1' }];
const chats = [{ id: 'c1', slug: 'ui-polisher' }];
const defs = [{ slug: 'ui-polisher', name: 'UI Polisher', provider: 'opencode' }];
const entered = { run: 'r1', agent: 'OpenCode', label: 'r1', following: true };
const polisher = { name: 'UI Polisher', seed: 'ui-polisher', provider: 'opencode' };

describe('the switch look', () => {
  it('uses the followed agent own avatar, the one in the header and the rail', () => {
    expect(switchLook('r1', runs, null, chats, defs)).toEqual(polisher);
  });

  it('keeps the same avatar when going back', () => {
    expect(switchLook(null, runs, entered, chats, defs)).toEqual(polisher);
  });

  it('falls back to the provider name when the agent is unknown', () => {
    expect(switchLook('r1', runs, null, [], defs)).toEqual({ name: 'OpenCode', seed: 'OpenCode', provider: 'OpenCode' });
  });

  it('has no look for a plain branch change', () => {
    expect(switchLook(null, runs, null, chats, defs)).toBeNull();
  });
});

describe('the switch message', () => {
  it('names the agent being followed', () => {
    expect(switchMessage('r1', polisher, null)).toBe('Following UI Polisher…');
  });

  it('falls back when nobody is known', () => {
    expect(switchMessage('r1', null, null)).toBe('Following the agent…');
  });

  it('says back when leaving an agent copy', () => {
    expect(switchMessage(null, polisher, entered)).toBe('Back to your branch…');
  });

  it('says switching for a plain branch change', () => {
    expect(switchMessage(null, null, null)).toBe('Switching…');
  });
});
