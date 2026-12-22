import { describe, expect, it, vi } from 'vitest';
import { MenuState, menuLayer } from './menu-layer';

const fake = () => {
  let attached = true;
  let bounds = { x: 0, y: 0, width: 800, height: 600 };
  const focus = vi.fn();
  const left = vi.fn();
  const layer = menuLayer({ setBounds: (next) => (bounds = next), focus }, { attach: () => void (attached = true), detach: () => void (attached = false), attached: () => attached, size: () => [800, 600] }, left);

  return { layer, focus, left, leave: () => (attached = true), over: () => (attached ? bounds.width * bounds.height : 0) };
};

describe('the layer of the account menu', () => {
  it('covers nothing until it is opened', () => {
    expect(fake().over()).toBe(0);
  });

  it('covers the window while open, and nothing once closed', () => {
    const { layer, focus, over } = fake();

    layer.show(MenuState.Open);
    expect(over()).toBe(800 * 600);
    expect(focus).toHaveBeenCalled();

    layer.show(MenuState.Closed);
    expect(over()).toBe(0);
  });

  it('covers nothing after opening and closing twice in a row, or closing twice', () => {
    const { layer, over } = fake();

    [MenuState.Open, MenuState.Open, MenuState.Closed, MenuState.Closed].forEach(layer.show);

    expect(over()).toBe(0);
  });

  it('stays away when the window is resized after it closed', () => {
    const { layer, over } = fake();
    layer.show(MenuState.Open);
    layer.show(MenuState.Closed);

    layer.resize();

    expect(over()).toBe(0);
  });

  it('is taken off, and told, if it is ever found over a window with no menu open', () => {
    const { layer, left, leave, over } = fake();
    layer.check();
    expect(left).not.toHaveBeenCalled();
    leave();

    layer.check();

    expect(over()).toBe(0);
    expect(left).toHaveBeenCalledTimes(1);
  });
});
