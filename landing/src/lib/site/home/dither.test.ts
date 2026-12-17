import { describe, expect, it } from 'vitest';
import { COLS, ROWS, Scene, nightCell, sceneCell } from './dither';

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

  describe('the footer night city', () => {
    const GRID = { cols: 200, rows: 150 };
    const cell = nightCell(GRID);
    const every = (test: (x: number, y: number, colour: string) => boolean) => {
      for (let y = 0; y < GRID.rows; y++) {
        for (let x = 0; x < GRID.cols; x++) {
          if (!test(x, y, cell(x, y))) {
            return false;
          }
        }
      }
      return true;
    };

    it('usa solo i colori del blog', () => {
      expect(every((_x, _y, colour) => PALETTE.includes(colour))).toBe(true);
    });

    it('il cielo parte nero e non ha arancione dietro le lettere, nel 70% alto', () => {
      expect(every((_x, y, colour) => y > GRID.rows * 0.7 || (colour !== '#ff5100' && colour !== '#ff8a3d'))).toBe(true);
      expect(cell(5, 0)).toBe('#0a0a0a');
    });

    it('la città occupa il fondo e non ha finestre accese dove sta il testo', () => {
      const bottom = GRID.rows - 1;
      expect(cell(3, bottom)).toBe('#1c0a05');
      expect(every((_x, y, colour) => y < GRID.rows - 26 || colour !== '#ff8a3d')).toBe(true);
    });

    it('non ha arancione sotto il bordo della città, dove sta il testo', () => {
      expect(every((_x, y, colour) => y < GRID.rows - 32 || colour !== '#ff5100')).toBe(true);
    });

    it('ha finestre accese più in alto', () => {
      expect(every((_x, y, colour) => colour !== '#ff8a3d' || y > GRID.rows * 0.7)).toBe(true);
      let lit = 0;
      for (let y = 0; y < GRID.rows; y++) {
        for (let x = 0; x < GRID.cols; x++) {
          lit += cell(x, y) === '#ff8a3d' ? 1 : 0;
        }
      }
      expect(lit).toBeGreaterThan(10);
    });
  });
});
