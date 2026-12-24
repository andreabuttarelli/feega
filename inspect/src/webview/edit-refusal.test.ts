import { describe, expect, it } from 'vitest';
import { Restore, restoreFor } from './edit-refusal';

describe('restoreFor', () => {
  it('a refused text edit puts the typed text back', () => {
    expect(restoreFor('Hello')).toBe(Restore.Text);
  });

  it('a refused style edit reloads the page so the screen matches the source', () => {
    expect(restoreFor(null)).toBe(Restore.Page);
  });
});
