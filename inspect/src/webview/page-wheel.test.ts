import { describe, expect, it } from 'vitest';
import { PageHeight } from './page-height';
import { wheelOwner } from './page-wheel';

const ACTIVE = '/::desktop';
const OTHER = '/::phone';

describe('who takes the wheel', () => {
  it('the active card scrolls its page when the height is fixed', () => {
    expect(wheelOwner({ height: PageHeight.Classic, active: ACTIVE, keys: [ACTIVE, OTHER] })).toBe(ACTIVE);
    expect(wheelOwner({ height: PageHeight.Device, active: ACTIVE, keys: [ACTIVE, OTHER] })).toBe(ACTIVE);
  });

  it('a full page never takes the wheel, the canvas pans as before', () => {
    expect(wheelOwner({ height: PageHeight.Full, active: ACTIVE, keys: [ACTIVE] })).toBeNull();
  });

  it('with no active card the canvas pans', () => {
    expect(wheelOwner({ height: PageHeight.Classic, active: null, keys: [ACTIVE] })).toBeNull();
  });

  it('a card that is not on the canvas takes nothing', () => {
    expect(wheelOwner({ height: PageHeight.Classic, active: '/gone', keys: [ACTIVE] })).toBeNull();
  });
});
