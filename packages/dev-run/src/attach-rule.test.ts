import { describe, expect, it } from 'vitest';
import { attachRefusal, NO_ATTACH_MESSAGE } from './attach-rule';
import { Framework } from './run-plan';

describe('attachRefusal', () => {
  it.each([Framework.Astro, Framework.Nuxt, Framework.Expo])('asks Feega to start the dev server of %s, which links elements through its own launch', (framework) => {
    expect(attachRefusal(framework)).toBe(NO_ATTACH_MESSAGE);
  });

  it('names Expo in the message', () => {
    expect(NO_ATTACH_MESSAGE).toContain('Expo');
  });

  it('lets Vite attach to a running server', () => {
    expect(attachRefusal(Framework.Vite)).toBeNull();
  });
});
