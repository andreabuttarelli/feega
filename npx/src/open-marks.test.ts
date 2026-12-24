import { describe, expect, it } from 'vitest';
import { SITE_SETTLED } from '../../packages/share-protocol/src/live';
import { markingPrint } from './open-marks';

function rig(file: string | undefined) {
  const printed: string[] = [];
  const marked: string[] = [];
  const say = markingPrint({ print: (line) => printed.push(line), file, nowMs: () => 1234, append: (_file, text) => marked.push(text) });

  return { say, printed, marked };
}

describe('the marks the host leaves for the machine to time its opening', () => {
  it('marks the lines that open a step, with the time, and still prints them', () => {
    const { say, printed, marked } = rig('/vercel/.feega-marks');

    say('feega: editing /app');
    say('Installing dependencies with npm (first run only)…');
    say('feega: dependencies installed in 17s');
    say(SITE_SETTLED);

    expect(marked).toEqual(['host 1234\n', 'install 1234\n', 'installed 1234\n', 'site 1234\n']);
    expect(printed).toHaveLength(4);
  });

  it('leaves every other line alone', () => {
    const { say, marked, printed } = rig('/vercel/.feega-marks');

    say('feega: started the dev server (npm run dev); app on http://127.0.0.1:5173/');

    expect(marked).toEqual([]);
    expect(printed).toHaveLength(1);
  });

  it('marks nothing without a file, as on a person computer', () => {
    const { say, marked, printed } = rig(undefined);

    say('feega: editing /app');

    expect(marked).toEqual([]);
    expect(printed).toEqual(['feega: editing /app']);
  });
});
