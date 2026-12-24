export const BOX_COLS = 50;
export const BOX_ROWS = 45;
export const BOX_FPS = 10;

export const BOX_COLORS: readonly string[] = [
  '#0e0e0e',
  '#13224d',
  '#1c3b94',
  '#2a5be0',
  '#1747c9',
  '#4c80ff',
  '#1f5eff',
  '#ffffff',
  '#ff7a3d',
  '#ff5100',
  '#c93f00',
  '#e65f20',
  '#d94500',
  '#ffb48f',
  '#e64900',
  '#b83a00',
  '#191919'
];

const index = (color: string): number => BOX_COLORS.indexOf(color);

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BAYER_SIZE = 4;
const BAYER_LEVELS = 16;
const WAVE_COLORS = ['#13224d', '#1c3b94', '#2a5be0'].map(index);
const WAVE_CENTER_X = 24.5;
const WAVE_CENTER_Y = 24;
const WAVE_MIN_RADIUS = 11;
const WAVE_LAST_ROW = 36;
const HEAD_X = 24.5;
const HEAD_BASE_Y = 20;
const HEAD_RADIUS = 9.6;
const BLINK_PERIOD_S = 4.3;
const BLINK_FROM_S = 4.1;
const GLANCE_HOLD_S = 1.7;
const GLANCE_OFFSETS = [[0, 0], [2, -1], [0, 0], [-2, -1], [0, 1]];
const EYE_COLUMNS = [21, 26];
const EYE_WIDTH = 2;
const EYE_HEIGHT = 5;
const BLINK_ROW = 2;
const FLAP_COLORS = { light: index('#e64900'), dark: index('#b83a00') };

export const boxFrame = (ms: number): number => Math.floor((ms / 1000) * BOX_FPS) / BOX_FPS;

export function boxCells(seconds: number): Uint8Array {
  const t = Math.floor(seconds * BOX_FPS + 1e-6) / BOX_FPS;
  const cells = new Uint8Array(BOX_COLS * BOX_ROWS);
  const put = (i: number, j: number, color: string | number): void => {
    if (i < 0 || j < 0 || i >= BOX_COLS || j >= BOX_ROWS) {
      return;
    }

    cells[j * BOX_COLS + i] = typeof color === 'number' ? color : index(color);
  };

  for (let j = 0; j < BOX_ROWS; j++) {
    for (let i = 0; i < BOX_COLS; i++) {
      const dx = i - WAVE_CENTER_X;
      const dy = j - WAVE_CENTER_Y;
      const r = Math.hypot(dx, dy * 1.05);
      const angle = Math.atan2(dy, dx);
      const wave = Math.max(0, Math.cos(r / 2.6 - t * 1.2 + Math.sin(angle * 2 + t * 0.3) * 0.8)) ** 2 * Math.max(0, 1 - (r - 9) / 15);
      const level = Math.floor(wave * 2.6 + (BAYER[(j % BAYER_SIZE) * BAYER_SIZE + (i % BAYER_SIZE)] + 0.5) / BAYER_LEVELS);

      if (r > WAVE_MIN_RADIUS && level > 0 && j < WAVE_LAST_ROW) {
        put(i, j, WAVE_COLORS[Math.min(WAVE_COLORS.length, level) - 1]);
      }
    }
  }

  const headY = HEAD_BASE_Y + Math.round(Math.sin(t * 1.1) * 1.2);

  for (let j = 8; j < 34; j++) {
    for (let i = 12; i < 38; i++) {
      const r = Math.hypot(i - HEAD_X, j - headY);
      if (r >= HEAD_RADIUS) {
        continue;
      }

      const shade = r > 8.7 && j > headY ? '#1747c9' : i - HEAD_X + j - headY < -9.5 ? '#4c80ff' : '#1f5eff';
      put(i, j, shade);
    }
  }

  const glance = GLANCE_OFFSETS[Math.floor(t / GLANCE_HOLD_S) % GLANCE_OFFSETS.length];
  const blinking = t % BLINK_PERIOD_S > BLINK_FROM_S;

  for (const column of EYE_COLUMNS) {
    for (let j = 0; j < EYE_HEIGHT; j++) {
      for (let i = 0; i < EYE_WIDTH; i++) {
        if (!blinking || j === BLINK_ROW) {
          put(column + i + glance[0], headY - 3 + j + glance[1], '#ffffff');
        }
      }
    }
  }

  for (let j = 27; j < 41; j++) {
    for (let i = 11; i < 39; i++) {
      let color = j < 29 ? '#ff7a3d' : '#ff5100';
      if (j > 38) {
        color = '#c93f00';
      }

      if (i > 35) {
        color = j < 29 ? '#e65f20' : '#d94500';
      }

      if (i >= 23 && i <= 26 && j > 28 && j < 35) {
        color = '#ffb48f';
      }

      put(i, j, color);
    }
  }

  for (let q = 0; q < 5; q++) {
    const row = 26 + Math.floor(q / 2);
    put(10 - q, row, FLAP_COLORS.light);
    put(10 - q, row + 1, FLAP_COLORS.dark);
    put(39 + q, row, FLAP_COLORS.light);
    put(39 + q, row + 1, FLAP_COLORS.dark);
  }

  for (let i = 13; i < 37; i++) {
    if ((i + 42) % 2) {
      put(i, 42, '#191919');
    }
  }

  return cells;
}
