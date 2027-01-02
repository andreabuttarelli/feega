type Wave = { x: number; reach: number; lift: number; speed: number; phase: number };

export const GLOW_HEIGHT_PX = 96;
export const GLOW_STEPS_PER_SECOND = 14;

const DOT_GAP_PX = 8;
const DOT_MIN_PX = 0.5;
const DOT_MAX_PX = 1.7;
const MAX_ALPHA = 0.75;
const FAINTEST = 0.06;
const DRIFT = 0.16;
const BREATH = 0.25;
const SHIMMER = 0.14;
const TURN = Math.PI * 2;

const WAVES: readonly Wave[] = [
  { x: 0.12, reach: 0.2, lift: 0.8, speed: 0.31, phase: 0 },
  { x: 0.5, reach: 0.24, lift: 1, speed: 0.43, phase: 2.1 },
  { x: 0.86, reach: 0.18, lift: 0.7, speed: 0.37, phase: 4.4 }
];

const liftAt = (across: number, seconds: number): number =>
  WAVES.reduce((most, { x, reach, lift, speed, phase }) => {
    const turn = seconds * speed + phase;
    const off = (across - x - Math.sin(turn) * DRIFT) / reach;

    return Math.max(most, lift * (1 + Math.cos(turn * 1.7) * BREATH) * Math.exp(-off * off));
  }, 0);

export function paintGlow(context: CanvasRenderingContext2D, width: number, shades: string[], seconds: number): void {
  context.clearRect(0, 0, width, GLOW_HEIGHT_PX);

  for (let x = DOT_GAP_PX / 2; x < width; x += DOT_GAP_PX) {
    const lift = liftAt(x / width, seconds);

    for (let y = GLOW_HEIGHT_PX - DOT_GAP_PX / 2; y > 0; y -= DOT_GAP_PX) {
      const depth = y / GLOW_HEIGHT_PX;
      const light = Math.min(1, lift * depth * depth * (1 + Math.sin(seconds * 2 + x * 0.05 + y * 0.11) * SHIMMER));

      if (light < FAINTEST) {
        continue;
      }

      context.globalAlpha = light * MAX_ALPHA;
      context.fillStyle = shades[Math.min(shades.length - 1, Math.floor(light * shades.length))];
      context.beginPath();
      context.arc(x, y, DOT_MIN_PX + light * (DOT_MAX_PX - DOT_MIN_PX), 0, TURN);
      context.fill();
    }
  }
}
