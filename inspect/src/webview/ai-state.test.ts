import { describe, expect, it } from 'vitest';
import { ai, aiRun, RunMode } from './ai-state.svelte';

describe('asking about the selected element', () => {
  it('only fills the composer when asked to draft', () => {
    ai.sending = false;
    aiRun('make it bigger', [], 'ctx', ai, RunMode.Draft);

    expect(ai.draft).toBe('make it bigger');
    expect(ai.sending).toBe(false);
  });

  it('asks the composer to send what was typed beside the page', () => {
    ai.sending = false;
    aiRun('make it bigger', [], 'ctx', ai, RunMode.Send);

    expect(ai.sending).toBe(true);
  });
});
