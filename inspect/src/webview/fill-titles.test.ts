import { describe, expect, it } from 'vitest';
import { FillScope, fillTitle } from './fill-titles';

describe('fill section titles', () => {
  it('the text fill is Text colour', () => {
    expect(fillTitle(FillScope.Text)).toBe('Text colour');
  });

  it('the background fill is Background', () => {
    expect(fillTitle(FillScope.Background)).toBe('Background');
  });

  it('no two fills share a title', () => {
    expect(fillTitle(FillScope.Text)).not.toBe(fillTitle(FillScope.Background));
  });
});
