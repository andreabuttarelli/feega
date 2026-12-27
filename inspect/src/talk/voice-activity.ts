export type Activity = { speaking: boolean; silentMs: number; spoke: boolean };

const WINDOW_SAMPLES = 48;
const QUIET_ROOM = 0.02;
const FLOOR_PERCENTILE = 0.2;
const NOISE_RATIO = 1.6;
const NOISE_MARGIN = 0.06;
const STUCK_SPEECH_SAMPLES = 150;
const CALIBRATION_SAMPLES = 10;

export function activityOf() {
  const window: number[] = Array<number>(WINDOW_SAMPLES).fill(QUIET_ROOM);
  let began: number | null = null;
  let lastVoiceAt = 0;
  let spoke = false;
  let louderRun = 0;
  let heard = 0;
  let calmest = Infinity;

  const floorOf = () => [...window].sort((a, b) => a - b)[Math.floor(WINDOW_SAMPLES * FLOOR_PERCENTILE)];

  return {
    push(level: number, atMs: number): Activity {
      began ??= atMs;
      lastVoiceAt = Math.max(lastVoiceAt, began);
      heard += 1;
      if (heard <= CALIBRATION_SAMPLES) {
        calmest = Math.min(calmest, level);
        window.fill(calmest);
      }
      const floor = floorOf();
      const speaking = level > Math.max(floor * NOISE_RATIO, floor + NOISE_MARGIN);
      louderRun = speaking ? louderRun + 1 : 0;
      if (louderRun >= STUCK_SPEECH_SAMPLES) {
        window.fill(level);
        louderRun = 0;
      } else if (!speaking) {
        window.shift();
        window.push(level);
      }
      if (speaking) {
        spoke = true;
        lastVoiceAt = atMs;
      }

      return { speaking, silentMs: atMs - lastVoiceAt, spoke };
    }
  };
}
