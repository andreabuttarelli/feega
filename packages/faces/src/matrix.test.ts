import { expect, test } from 'vitest';
import { joined, turned, type Matrix } from './matrix';

const at = ([a, b, c, d, e, f]: Matrix, x: number, y: number) => [a * x + c * y + e, b * x + d * y + f].map((one) => Math.round(one * 100) / 100);

test('a joined transform applies the last part first, as in SVG', () => {
  const moved: Matrix = [1, 0, 0, 1, 10, 0];

  expect(at(joined(moved, turned(90)), 1, 0)).toEqual([10, 1]);
  expect(at(joined(turned(90), moved), 1, 0)).toEqual([0, 11]);
  expect(at(turned(90, 5, 5), 5, 5)).toEqual([5, 5]);
});
