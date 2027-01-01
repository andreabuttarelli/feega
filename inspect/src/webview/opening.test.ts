import { afterEach, describe, expect, it, vi } from 'vitest';
import { StepId, StepState } from '../../../packages/opening-progress/src';
import { OPENING_POLL_MS, OPENING_RETRY_MS, opening, startOpening, stepLineOf } from './opening.svelte';

describe('opening helpers', () => {
  it('uses the active step label when available', () => {
    expect(
      stepLineOf([
        { id: StepId.Files, state: StepState.Done, startedAtMs: null, usualMs: null },
        { id: StepId.Installing, state: StepState.Active, startedAtMs: null, usualMs: null }
      ])
    ).toBe('adding what it needs');
  });

  it('falls back to the last completed step or a neutral line', () => {
    expect(stepLineOf([{ id: StepId.Files, state: StepState.Done, startedAtMs: null, usualMs: null }])).toBe('getting your files');
    expect(stepLineOf([])).toBe('opening your project');
  });

  it('keeps fast poll and retry intervals', () => {
    expect(OPENING_POLL_MS).toBe(1000);
    expect(OPENING_RETRY_MS).toBe(300);
  });
});

describe('while the project opens', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.assign(opening, { active: false, ready: false, problem: null });
  });

  const answering = (status: number, body: object = {}) => {
    const replace = vi.fn();
    vi.stubGlobal('location', { replace });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));
    Object.assign(opening, { active: true, ready: false, problem: null });

    return { replace, stop: startOpening() };
  };

  it('says so instead of waiting for ever when the project is not open to the person any more', async () => {
    const { stop } = answering(403);

    await vi.waitFor(() => expect(opening.problem?.message).toBeTruthy());
    stop();
  });

  it('follows the project to its new address', async () => {
    const { replace, stop } = answering(200, { next: 'https://oh.feega.test/s/new' });

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('https://oh.feega.test/s/new'));
    stop();
  });
});
