export type Activity = { speaking: boolean; silentMs: number; spoke: boolean };

const WINDOW_SAMPLES = 48;
const QUIET_ROOM = 0.02;
const FLOOR_PERCENTILE = 0.2;
const NOISE_RATIO = 1.6;
const NOISE_MARGIN = 0.06;

export function activityOf() {
  const window: number[] = Array<number>(WINDOW_SAMPLES).fill(QUIET_ROOM);
  let began: number | null = null;
  let lastVoiceAt = 0;
  let spoke = false;

  const floorOf = () => [...window].sort((a, b) => a - b)[Math.floor(WINDOW_SAMPLES * FLOOR_PERCENTILE)];

  return {
    push(level: number, atMs: number): Activity {
      began ??= atMs;
      lastVoiceAt = Math.max(lastVoiceAt, began);
      window.shift();
      window.push(level);
      const floor = floorOf();
      const speaking = level > Math.max(floor * NOISE_RATIO, floor + NOISE_MARGIN);
      if (speaking) {
        spoke = true;
        lastVoiceAt = atMs;
      }

      return { speaking, silentMs: atMs - lastVoiceAt, spoke };
    }
  };
}
