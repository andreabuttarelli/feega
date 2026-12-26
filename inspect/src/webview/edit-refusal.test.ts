import { describe, expect, it } from 'vitest';
import { Restore, restoreFor, refusalNote, refusalText } from './edit-refusal';

describe('restoreFor', () => {
  it('a refused text edit puts the typed text back', () => {
    expect(restoreFor('Hello')).toBe(Restore.Text);
  });

  it('a refused style edit reloads the page so the screen matches the source', () => {
    expect(restoreFor(null)).toBe(Restore.Page);
  });
});

describe('refusalNote', () => {
  it('says in plain words that the page went back, without file names', () => {
    expect(refusalNote(Restore.Page)).toBe('This change could not be saved, so the page went back');
    expect(refusalNote(Restore.Text)).toBe('This text could not be saved, so it went back');
  });
});

describe('refusalText', () => {
  it('adds why and where the text lives when the host says it', () => {
    expect(refusalText(Restore.Text, 'This text comes from data: `LINKS` (nav.ts:3).')).toBe('This text could not be saved, so it went back. This text comes from data: `LINKS` (nav.ts:3).');
  });

  it('is only the note when the host gave no reason', () => {
    expect(refusalText(Restore.Text, undefined)).toBe('This text could not be saved, so it went back');
  });
});
