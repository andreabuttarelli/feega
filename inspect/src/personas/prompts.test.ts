import { describe, expect, it } from 'vitest';
import { Severity } from '../webview/swarm-scenario';
import { fixNotePrompt, reviewAsPrompt, suggestPrompt } from './prompts';
import { ReviewStatus, type ReviewNote } from './reviews';

const note: ReviewNote = { id: 'n1', route: '/pricing', persona: 'mia', device: 'phone', source: 'src/p.svelte:4', text: 'Price hidden', severity: Severity.Blocker, status: ReviewStatus.Open, at: 1 };

describe('persona prompts', () => {
  it('asks the agent to draft personas from the site and save them', () => {
    const prompt = suggestPrompt();

    expect(prompt).toContain('feega_personas_suggest');
    expect(prompt).toContain('feega_personas_write');
  });

  it('asks the agent to review a page as a persona on a device', () => {
    expect(reviewAsPrompt('/pricing', 'mia', 'phone')).toMatch(/feega_review_screen.*\/pricing.*mia.*phone/s);
  });

  it('asks the agent to fix the note and then check it again as the same persona', () => {
    const prompt = fixNotePrompt(note, 'src/p.svelte');

    expect(prompt).toContain('Price hidden');
    expect(prompt).toContain('src/p.svelte');
    expect(prompt).toContain('blocker');
    expect(prompt).toMatch(/feega_review_screen.*\/pricing.*mia.*phone/s);
    expect(prompt).toMatch(/feega_review_note.*n1.*resolved/s);
  });
});
