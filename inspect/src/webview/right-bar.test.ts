import { describe, expect, it } from 'vitest';
import { Mode } from '../messages';
import { barSelection } from './right-bar';

describe('right bar selection', () => {
  const pick = { tag: 'h1' };
  const selection = { picked: pick, several: false };

  it('shows the selection in Design', () => {
    expect(barSelection(Mode.Design, selection)).toEqual(selection);
  });

  it('shows no selection in Navigate, as when nothing is selected', () => {
    expect(barSelection(Mode.Navigate, selection)).toEqual({ picked: null, several: false });
    expect(barSelection(Mode.Navigate, { picked: pick, several: true })).toEqual({ picked: null, several: false });
  });

  it('does not touch the selection it is given', () => {
    barSelection(Mode.Navigate, selection);

    expect(selection).toEqual({ picked: pick, several: false });
  });
});
