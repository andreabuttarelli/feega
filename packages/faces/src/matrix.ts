export type Matrix = [number, number, number, number, number, number];

const HALF_TURN_DEG = 180;

export const joined = (first: Matrix, ...rest: Matrix[]): Matrix =>
  rest.reduce<Matrix>(([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f], first);

export function turned(degrees: number, x = 0, y = 0): Matrix {
  const angle = (degrees * Math.PI) / HALF_TURN_DEG;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y];
}
