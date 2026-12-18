import { describe, expect, it } from 'vitest';
import { Severity } from '../webview/swarm-scenario';
import { fixNotePrompt, reviewPagePrompt } from './prompts';
import { ReviewStatus, type ReviewNote } from './reviews';

const note: ReviewNote = { id: 'n1', route: '/pricing', persona: 'mia', device: 'phone', source: 'src/p.svelte:4', text: 'Price hidden', severity: Severity.Blocker, status: ReviewStatus.Open, at: 1 };

describe('persona prompts', () => {
  it('asks the agent to spawn its own testers for a page', () => {
    expect(reviewPagePrompt('/pricing')).toMatch(/\/pricing.*feega_swarm start/s);
    expect(reviewPagePrompt('/pricing')).not.toMatch(/persona/);
  });

  it('asks the agent to fix the note and then check it again as the same persona', () => {
    const prompt = fixNotePrompt(note, 'src/p.svelte');

    expect(prompt).toContain('Price hidden');
    expect(prompt).toContain('src/p.svelte');
    expect(prompt).toContain('blocker');
    expect(prompt).toMatch(/feega_review screen.*\/pricing.*mia.*phone/s);
    expect(prompt).toMatch(/feega_review note.*n1.*resolved/s);
  });
});
