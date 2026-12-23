export const BOX_WIDTH = 200;
export const BOX_HEIGHT = 180;
export const BOX_STEPS_PER_SECOND = 10;

const COLUMNS = 50;
const ROWS = 45;
const CELL = BOX_WIDTH / COLUMNS;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BAYER_SIDE = 4;
const WAVE_COLORS = ['', '#13224d', '#1c3b94', '#2a5be0'];
const FACE_CENTER_X = 24.5;
const FACE_TOP = 20;
const FACE_RADIUS = 9.6;
const FACE_BLUE = '#1f5eff';
const FACE_LIGHT = '#4c80ff';
const FACE_SHADE = '#1747c9';
const EYES = [21, 26];
const LOOKS = [[0, 0], [2, -1], [0, 0], [-2, -1], [0, 1]];
const LOOK_SECONDS = 1.7;
const BLINK_PERIOD = 4.3;
const BLINK_AT = 4.1;
const BOX_LEFT = 11;
const BOX_RIGHT = 39;
const BOX_TOP = 27;
const BOX_BOTTOM = 41;
const FLAP_ROWS = 2;

export const stepOfBox = (seconds: number): number => Math.floor(seconds * BOX_STEPS_PER_SECOND) / BOX_STEPS_PER_SECOND;

const boxColor = (i: number, j: number): string => {
  const flap = j < BOX_TOP + FLAP_ROWS;
  if (i >= 23 && i <= 26 && j > 28 && j < 35) {
    return '#ffb48f';
  }
  if (j > 38) {
    return i > 35 ? '#d94500' : '#c93f00';
  }
  if (i > 35) {
    return flap ? '#e65f20' : '#d94500';
  }

  return flap ? '#ff7a3d' : '#ff5100';
};

export function drawBox(context: CanvasRenderingContext2D, seconds: number): void {
  const step = stepOfBox(seconds);
  const cell = (i: number, j: number, color: string) => {
    context.fillStyle = color;
    context.fillRect(i * CELL + 0.25, j * CELL + 0.25, CELL - 0.5, CELL - 0.5);
  };

  context.clearRect(0, 0, BOX_WIDTH, BOX_HEIGHT);

  for (let j = 0; j < ROWS; j += 1) {
    for (let i = 0; i < COLUMNS; i += 1) {
      const dx = i - FACE_CENTER_X;
      const dy = j - 24;
      const r = Math.hypot(dx, dy * 1.05);
      const angle = Math.atan2(dy, dx);
      const wave = Math.max(0, Math.cos(r / 2.6 - step * 1.2 + Math.sin(angle * 2 + step * 0.3) * 0.8)) ** 2 * Math.max(0, 1 - (r - 9) / 15);
      const level = Math.floor(wave * 2.6 + (BAYER[(j % BAYER_SIDE) * BAYER_SIDE + (i % BAYER_SIDE)] + 0.5) / 16);
      if (r > 11 && level > 0 && j < 36) {
        cell(i, j, WAVE_COLORS[Math.min(3, level)]);
      }
    }
  }

  const bob = Math.round(Math.sin(step * 1.1) * 1.2);
  const cy = FACE_TOP + bob;
  for (let j = 8; j < 34; j += 1) {
    for (let i = 12; i < 38; i += 1) {
      const r = Math.hypot(i - FACE_CENTER_X, j - cy);
      if (r < FACE_RADIUS) {
        cell(i, j, r > 8.7 && j > cy ? FACE_SHADE : i - FACE_CENTER_X + j - cy < -9.5 ? FACE_LIGHT : FACE_BLUE);
      }
    }
  }

  const look = LOOKS[Math.floor(seconds / LOOK_SECONDS) % LOOKS.length];
  const blink = seconds % BLINK_PERIOD > BLINK_AT;
  for (const x of EYES) {
    for (let j = 0; j < 5; j += 1) {
      for (let i = 0; i < 2; i += 1) {
        if (!blink || j === 2) {
          cell(x + i + look[0], cy - 3 + j + look[1], '#fff');
        }
      }
    }
  }

  for (let j = BOX_TOP; j < BOX_BOTTOM; j += 1) {
    for (let i = BOX_LEFT; i < BOX_RIGHT; i += 1) {
      cell(i, j, boxColor(i, j));
    }
  }
  for (let q = 0; q < 5; q += 1) {
    const row = 26 + Math.floor(q / 2);
    cell(10 - q, row, '#e64900');
    cell(10 - q, row + 1, '#b83a00');
    cell(39 + q, row, '#e64900');
    cell(39 + q, row + 1, '#b83a00');
  }
  for (let i = BOX_LEFT + 2; i < BOX_RIGHT - 2; i += 2) {
    cell(i + 1, BOX_BOTTOM + 1, '#191919');
  }
}
