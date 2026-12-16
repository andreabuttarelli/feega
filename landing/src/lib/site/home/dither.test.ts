import { describe, expect, it } from 'vitest';
import { COLS, ROWS, Scene, sceneCell } from './dither';

const PALETTE = ['#0a0a0a', '#ff5100', '#ff8a3d', '#004dff', '#0038a8', '#001a66', '#7a2500', '#1c0a05', '#f0eee9'];

describe('dither', () => {
  it.each(Object.values(Scene))('la scena %s usa solo i colori del blog', (scene) => {
    const colours = new Set<string>();
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        colours.add(sceneCell(scene, x, y));
      }
    }

    expect([...colours].filter((c) => !PALETTE.includes(c))).toEqual([]);
  });

  it('la stessa cella dà sempre lo stesso colore', () => {
    expect(sceneCell(Scene.Forge, 30, 20)).toBe(sceneCell(Scene.Forge, 30, 20));
  });
});
