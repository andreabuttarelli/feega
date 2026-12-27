import { describe, expect, it } from 'vitest';
import type { HomeBridge } from './home-bridge';
import { capabilitiesOf, engineChoice, possible } from './capabilities';
import { ActionId } from './intent';

const full = { pickFolder: () => Promise.resolve(null), checkUpdates: () => undefined, signInAgent: () => Promise.resolve(true), product: {} } as unknown as HomeBridge;
const tablet = {} as HomeBridge;

describe('home capabilities', () => {
  it('a desktop bridge offers every action', () => {
    expect(capabilitiesOf(full)).toEqual({ folders: true, product: true, updates: true, agentSignIn: true });
  });

  it('a bridge without them offers none, so their buttons are absent', () => {
    expect(capabilitiesOf(tablet)).toEqual({ folders: false, product: false, updates: false, agentSignIn: false });
  });

  it('no bridge offers none', () => {
    expect(capabilitiesOf(undefined).folders).toBe(false);
  });

  it('a bridge that cannot pick a folder asks where to work', () => {
    expect(engineChoice(tablet, null)).toBe(true);
    expect(engineChoice(full, null)).toBe(false);
    expect(engineChoice(tablet, 'cloud')).toBe(false);
  });

  it('on a bridge without them, desktop only actions are not possible and the rest are', () => {
    const have = capabilitiesOf(tablet);

    expect([ActionId.OpenFolder, ActionId.NewProduct, ActionId.CloneGithub, ActionId.Update].map((one) => possible(one, have))).toEqual([false, false, false, false]);
    expect([ActionId.OpenProject, ActionId.SignIn, ActionId.OpenSettings].map((one) => possible(one, have))).toEqual([true, true, true]);
  });
});
