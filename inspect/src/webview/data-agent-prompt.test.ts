import { describe, expect, it } from 'vitest';
import { DataEmptyKind, dataAgentPrompt } from './data-agent-prompt';

describe('the prompt that opens the agent chat from an empty Data mode', () => {
  it('asks the agent to inspect the data layer and build views read-only first through feega_view', () => {
    const prompt = dataAgentPrompt(DataEmptyKind.Fresh);

    expect(prompt).toMatch(/feega_view/);
    expect(prompt).toMatch(/functions file/);
    expect(prompt).toMatch(/read-only/);
    expect(prompt).toMatch(/inspect/i);
  });

  it('never tells the agent to approve, enable or confirm anything', () => {
    for (const kind of Object.values(DataEmptyKind)) {
      expect(dataAgentPrompt(kind)).toMatch(/I approve/);
      expect(dataAgentPrompt(kind)).not.toMatch(/you (can )?approve|auto-approve/i);
    }
  });

  it('asks about the empty source when the views exist but hold no rows', () => {
    const prompt = dataAgentPrompt(DataEmptyKind.NoRows, 'Waitlist');

    expect(prompt).toContain('Waitlist');
    expect(prompt).toMatch(/no rows/);
    expect(prompt).not.toEqual(dataAgentPrompt(DataEmptyKind.Fresh));
  });
});
