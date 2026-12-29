import { describe, expect, it } from 'vitest';
import { phoneScopeLimit, type PhoneScope } from './phone-scope';
import { phoneHears, phoneSays } from './phone-standing';

const scope: PhoneScope = { root: '.', ownsChat: (id) => id === 'mine', sees: async () => true, decided: async () => true, names: () => true, offers: async () => true };

const look = { shape: 'ball', color: '#ff5100', face: 'happy' };

describe('the agent at the top of a phone chat', () => {
  it('may dress its own chat and carries nothing else', () => {
    expect(phoneSays({ kind: 'feego-face-set', chat: 'mine', look: { ...look, extra: 1 }, path: '/x' })).toEqual({ kind: 'feego-face-set', chat: 'mine', look });
  });

  it('needs a chat and a whole look', () => {
    expect(phoneSays({ kind: 'feego-face-set', look })).toBeNull();
    expect(phoneSays({ kind: 'feego-face-set', chat: 'mine', look: { shape: 'ball' } })).toBeNull();
  });

  it('may not dress a chat it does not own', async () => {
    expect(await phoneScopeLimit({ kind: 'feego-face-set', chat: 'theirs', look }, scope)).not.toBeNull();
    expect(await phoneScopeLimit({ kind: 'feego-face-set', chat: 'mine', look }, scope)).toBeNull();
  });

  it('lists routines and switches one', () => {
    expect(phoneSays({ kind: 'routines-list' })).toEqual({ kind: 'routines-list' });
    expect(phoneSays({ kind: 'routine-enable', id: 'daily-check', enabled: false, root: '/x' })).toEqual({ kind: 'routine-enable', id: 'daily-check', enabled: false });
    expect(phoneSays({ kind: 'routine-enable', id: '../x', enabled: true })).toBeNull();
    expect(phoneSays({ kind: 'routine-enable', id: 'daily-check', enabled: 'yes' })).toBeNull();
  });

  it('never hears the secret of a routine hook', () => {
    const heard = phoneHears(JSON.stringify({ kind: 'routines', routines: [{ id: 'a', name: 'A', hook: { url: 'u', secret: 's3cret' } }] }));

    expect(JSON.parse(heard!)).toEqual({ kind: 'routines', routines: [{ id: 'a', name: 'A' }] });
  });
});
