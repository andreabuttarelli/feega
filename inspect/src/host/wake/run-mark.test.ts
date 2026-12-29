import { describe, expect, it } from 'vitest';
import { markedLaunch } from './run-mark';

const launch = { command: 'agent', args: [], env: { KEEP: '1' } };

describe('the launch of a run', () => {
  it('marks every AI request with the run', () => {
    expect(markedLaunch(launch, 'r1').env).toEqual({ KEEP: '1', ANTHROPIC_CUSTOM_HEADERS: 'x-feega-run: r1' });
  });

  it('is untouched outside a run', () => {
    expect(markedLaunch(launch, undefined)).toBe(launch);
  });
});
