import { encode } from 'uqr';

export type Qr = { size: number; path: string };

export function qrOf(text: string): Qr {
  const { size, data } = encode(text, { border: 0, ecc: 'M' });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('');

  return { size, path };
}

export type FaceQr = { size: number; cells: { x: number; y: number }[]; face: { cx: number; cy: number; r: number } };

const FACE_SHARE = 0.11;

export function faceQrOf(text: string): FaceQr {
  const { size, data } = encode(text, { border: 0, ecc: 'Q' });
  const face = { cx: size / 2, cy: size / 2, r: size * FACE_SHARE };
  const cells = data.flatMap((row, y) => row.flatMap((dark, x) => (dark && Math.hypot(x + 0.5 - face.cx, y + 0.5 - face.cy) > face.r + 1 ? [{ x, y }] : [])));

  return { size, cells, face };
}
