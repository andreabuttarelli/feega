import { describe, expect, it } from 'vitest';
import { heroCell } from './hero-scene';

describe('heroCell animation', () => {
  it('subtly shifts sky and sea pixels over time while keeping the palette intact', () => {
    const size = { cols: 80, rows: 100 };
    const start = heroCell(size, 0);
    const later = heroCell(size, 2.4);
    let changed = 0;
    const total = size.cols * size.rows;

    for (let y = 0; y < size.rows; y++) {
      for (let x = 0; x < size.cols; x++) {
        const a = start(x, y);
        const b = later(x, y);
        expect(a).toMatch(/^#[0-9a-f]{6}$/);
        expect(b).toMatch(/^#[0-9a-f]{6}$/);
        if (a !== b) {
          changed += 1;
        }
      }
    }

    expect(changed).toBeGreaterThan(20);
    expect(changed).toBeLessThan(total * 0.45);
  });
});
