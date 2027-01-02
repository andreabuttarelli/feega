import { describe, expect, it } from 'vitest';
import { CELL, Fade, eyeAt, stepOf, STAGE, STEPS_PER_SECOND, Tone, waveOf, WaveMood } from './wave';

const SLOWDOWN = 4;
const FRAME_BUDGET_MS = 2;
const SAMPLE_FRAMES = 300;
const SAMPLE_BATCHES = 9;
const MICROSECONDS_PER_MS = 1000;
const STEP_SECONDS = 1 / STEPS_PER_SECOND;
const HOLE = 64;
const HALF_CELL = 4;

const cellsIn = (frame: ReturnType<ReturnType<typeof waveOf>['frame']>) => frame.groups.reduce((total, group) => total + group.rects.length / 2, 0);

describe('the pixel wave around Feego', () => {
  it('steps at 14 frames a second, so two instants inside one step draw the same frame', () => {
    const wave = waveOf(WaveMood.Waiting);

    expect(stepOf(0.2)).toBe(stepOf(0.2 + 0.01));
    expect(wave.frame(0.2).groups).toEqual(wave.frame(0.2 + 0.01).groups);
    expect(wave.frame(0.2).groups).not.toEqual(wave.frame(0.2 + 3 * STEP_SECONDS).groups);
  });

  it('leaves the face clear and fills only the stage', () => {
    const { groups } = waveOf(WaveMood.Waiting).frame(1.9);

    for (const { rects } of groups) {
      for (let i = 0; i < rects.length; i += 2) {
        expect(Math.hypot(rects[i] + HALF_CELL - STAGE.cx, rects[i + 1] + HALF_CELL - STAGE.cy)).toBeGreaterThanOrEqual(HOLE - 1);
        expect(rects[i]).toBeLessThan(STAGE.width);
        expect(rects[i + 1]).toBeLessThan(STAGE.height);
      }
    }
  });

  it('uses blue near the face and paper far from it', () => {
    const tones = new Set(waveOf(WaveMood.Waiting).frame(1.9).groups.map((group) => group.tone));

    expect(tones).toEqual(new Set([Tone.Paper, Tone.Blue, Tone.Glow]));
  });

  it('runs outward while waiting and inward when done', () => {
    expect(waveOf(WaveMood.Waiting).frame(2).groups).not.toEqual(waveOf(WaveMood.Done).frame(2).groups);
  });

  it('batches the cells in few groups so a frame is a few fills', () => {
    const frame = waveOf(WaveMood.Waiting).frame(1.9);

    expect(cellsIn(frame)).toBeGreaterThan(800);
    expect(frame.groups.length).toBeLessThan(30);
  });

  it('looks around: it rests, glances, and returns to the middle', () => {
    expect(eyeAt(0)).toEqual({ x: 0, y: 0 });
    expect(eyeAt(1.6 + 0.3)).toEqual({ x: 7, y: -7 });
    expect(eyeAt(1.6 * 2 + 0.3)).toEqual({ x: 0, y: 0 });
  });

  it('costs under 2 ms a frame on a CPU four times slower', () => {
    const wave = waveOf(WaveMood.Waiting);
    for (let i = 0; i < 30; i += 1) {
      wave.frame(i * STEP_SECONDS);
    }

    const perFrameOfBatch = () => {
      const started = process.cpuUsage();
      for (let i = 0; i < SAMPLE_FRAMES; i += 1) {
        wave.frame(i * STEP_SECONDS);
      }
      const spent = process.cpuUsage(started);

      return (spent.user + spent.system) / MICROSECONDS_PER_MS / SAMPLE_FRAMES;
    };
    const perFrame = Math.min(...Array.from({ length: SAMPLE_BATCHES }, perFrameOfBatch));

    expect(perFrame * SLOWDOWN).toBeLessThan(FRAME_BUDGET_MS);
  });
});

describe('the wave over a whole phone screen', () => {
  const screen = { width: 393, height: 852, cx: 196, cy: 420, fade: Fade.Edges };
  const drawn = (seconds: number) => waveOf(WaveMood.Waiting, screen).frame(seconds).groups.flatMap(({ rects }) => Array.from({ length: rects.length / 2 }, (_, at) => ({ x: rects[2 * at], y: rects[2 * at + 1] })));
  const moments = [0, 1.3, 2.6, 3.9];

  it('dies out before every edge, so no side shows a straight border', () => {
    const touching = moments.flatMap(drawn).filter(({ x, y }) => x < CELL || y < CELL || x > screen.width - 2 * CELL || y > screen.height - 2 * CELL);

    expect(touching).toEqual([]);
  });

  it('travels far above and below the face', () => {
    const rows = moments.flatMap(drawn).map(({ y }) => y);

    expect(Math.min(...rows)).toBeLessThan(screen.cy - 300);
    expect(Math.max(...rows)).toBeGreaterThan(screen.cy + 300);
  });
});
