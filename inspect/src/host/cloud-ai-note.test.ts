import { describe, expect, it } from 'vitest';
import { aiNoteOf, OFF_LINE, OUT_LINE } from './cloud-ai-note';

const credits = (balance: number) => ({ balance, buyUrl: 'https://oh.feega.app/app/settings/billing', enabled: true });

describe('what Feego says when its AI cannot answer in a Cloud machine', () => {
  it('says nothing while the machine can reach the AI and has credits', async () => {
    expect(await aiNoteOf({ credential: async () => 'token', credits: async () => credits(40) })).toBeNull();
  });

  it('says the AI is not switched on when the machine has no credential', async () => {
    expect(await aiNoteOf({ credential: async () => null, credits: async () => null })).toEqual({ line: OFF_LINE, buyUrl: null });
  });

  it('says the credits are used and offers more when the balance is empty', async () => {
    expect(await aiNoteOf({ credential: async () => 'token', credits: async () => credits(0) })).toEqual({ line: OUT_LINE, buyUrl: 'https://oh.feega.app/app/settings/billing' });
  });

  it('does not guess when the balance cannot be read', async () => {
    expect(await aiNoteOf({ credential: async () => 'token', credits: async () => { throw new Error('offline'); } })).toBeNull();
  });
});
