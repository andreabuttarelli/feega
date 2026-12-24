import { describe, expect, it } from 'vitest';
import { Restore, restoreFor, refusalNote } from './edit-refusal';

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
