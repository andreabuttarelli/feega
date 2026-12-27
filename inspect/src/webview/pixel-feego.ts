const COLS = 50;
const ROWS = 45;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const HALO = ['', '#13224d', '#1c3b94', '#2a5be0'];
const GLANCES = [[0, 0], [2, -1], [0, 0], [-2, -1], [0, 1]];
const WHITE = '#fff';

type Paint = (col: number, row: number, colour: string) => void;

function halo(paint: Paint, t: number) {
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const dx = i - 24.5;
      const dy = j - 24;
      const r = Math.hypot(dx, dy * 1.05);
      const a = Math.atan2(dy, dx);
      const wave = Math.max(0, Math.cos(r / 2.6 - t * 1.2 + Math.sin(a * 2 + t * 0.3) * 0.8)) ** 2 * Math.max(0, 1 - (r - 9) / 15);
      const n = Math.floor(wave * 2.6 + (BAYER[(j % 4) * 4 + (i % 4)] + 0.5) / 16);
      if (r > 11 && n > 0 && j < 36) {
        paint(i, j, HALO[Math.min(3, n)]);
      }
    }
  }
}

function head(paint: Paint, t: number) {
  const cy = 20 + Math.round(Math.sin(t * 1.1) * 1.2);
  for (let j = 8; j < 34; j++) {
    for (let i = 12; i < 38; i++) {
      const r = Math.hypot(i - 24.5, j - cy);
      if (r < 9.6) {
        paint(i, j, r > 8.7 && j > cy ? '#1747c9' : i - 24.5 + j - cy < -9.5 ? '#4c80ff' : '#1f5eff');
      }
    }
  }
  const look = GLANCES[Math.floor(t / 1.7) % 5];
  const blink = t % 4.3 > 4.1;
  for (const left of [21, 26]) {
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 2; i++) {
        if (!blink || j === 2) {
          paint(left + i + look[0], cy - 3 + j + look[1], WHITE);
        }
      }
    }
  }
}

function body(paint: Paint) {
  for (let j = 27; j < 41; j++) {
    for (let i = 11; i < 39; i++) {
      let k = j < 29 ? '#ff7a3d' : '#ff5100';
      if (j > 38) {
        k = '#c93f00';
      }
      if (i > 35) {
        k = j < 29 ? '#e65f20' : '#d94500';
      }
      if (i >= 23 && i <= 26 && j > 28 && j < 35) {
        k = '#ffb48f';
      }
      paint(i, j, k);
    }
  }
  for (let q = 0; q < 5; q++) {
    for (const x of [10 - q, 39 + q]) {
      paint(x, 26 + Math.floor(q / 2), '#e64900');
      paint(x, 27 + Math.floor(q / 2), '#b83a00');
    }
  }
  for (let i = 13; i < 37; i++) {
    if ((i + 42) % 2) {
      paint(i, 42, '#191919');
    }
  }
}

export type Grid = { cell: number; gap: number };

export const gridFor = (shownWidth: number, ratio: number): Grid => ({ cell: Math.max(2, Math.round((shownWidth * ratio) / COLS)), gap: Math.max(1, Math.round(ratio)) });

export const canvasSize = (grid: Grid) => ({ width: COLS * grid.cell, height: ROWS * grid.cell });

export function drawFeego(canvas: HTMLCanvasElement, t: number, grid: Grid) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const stepped = Math.floor(t * 10) / 10;
  const paint: Paint = (col, row, colour) => {
    ctx.fillStyle = colour;
    ctx.fillRect(col * grid.cell, row * grid.cell, grid.cell - grid.gap, grid.cell - grid.gap);
  };
  halo(paint, stepped);
  head(paint, t);
  body(paint);
}
