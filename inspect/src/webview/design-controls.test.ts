import { describe, expect, it } from 'vitest';
import { Kind } from '@feega/live-edit/design-kind';
import type { DesignItem } from '../messages';
import { Control, controlOf, familyOf, modeOfTheme, unitsOf, valueIn, withFamily } from './design-controls';
import { Unit } from './units';

const item = (kind: Kind, value: string, modes?: Record<string, string>): DesignItem => ({ id: `${kind}:--x`, kind, value, modes, token: '--x', count: 0, uses: [] });

describe('controlOf', () => {
  it('gives each kind of token the control the Style tab uses for it', () => {
    expect(
      [
        item(Kind.Colour, '#1d3557'),
        item(Kind.Font, "'Inter', sans-serif"),
        item(Kind.Size, '1.25rem'),
        item(Kind.Spacing, '0.25rem'),
        item(Kind.Radius, '12px'),
        item(Kind.Shadow, '0 2px 4px rgba(0, 0, 0, 0.1)'),
        item(Kind.Other, '0.05em')
      ].map((i) => controlOf(i, 'Light'))
    ).toEqual([Control.Colour, Control.Font, Control.Length, Control.Length, Control.Length, Control.Shadow, Control.Text]);
  });

  it('falls back to a text field when the value is not one the control reads', () => {
    expect([item(Kind.Colour, 'var(--other)'), item(Kind.Spacing, 'calc(1rem + 2px)'), item(Kind.Size, 'clamp(1rem, 2vw, 2rem)')].map((i) => controlOf(i, 'Light'))).toEqual([Control.Text, Control.Text, Control.Text]);
  });

  it('reads the value of the theme shown', () => {
    expect(controlOf(item(Kind.Colour, '#fff', { Light: '#fff', Dark: 'var(--other)' }), 'Dark')).toBe(Control.Text);
  });
});

describe('valueIn', () => {
  it('is the value of the theme, or the base value when the theme does not declare it', () => {
    const token = item(Kind.Colour, '#fff', { Light: '#fff', Dark: '#000' });

    expect([valueIn(token, 'Dark'), valueIn(token, 'Corporate'), valueIn(item(Kind.Colour, '#abc'), 'Dark')]).toEqual(['#000', '#fff', '#abc']);
  });
});

describe('modeOfTheme', () => {
  it('maps the previewed theme to the mode its tokens are declared in', () => {
    expect(['default', 'light', 'dark', 'corporate'].map(modeOfTheme)).toEqual(['Light', 'Light', 'Dark', 'Corporate']);
  });
});

describe('unitsOf', () => {
  it('offers the units the Style tab offers for that kind', () => {
    expect([Kind.Radius, Kind.Size, Kind.Spacing].map(unitsOf)).toEqual([[Unit.Px, Unit.Rem, Unit.Percent], [Unit.Px, Unit.Rem, Unit.Em], [Unit.Px, Unit.Rem, Unit.Em]]);
  });
});

describe('fonts', () => {
  it('reads the first family of a stack, unquoted', () => {
    expect([familyOf("'Playfair Display', serif"), familyOf('Inter, sans-serif'), familyOf('"Geist"')]).toEqual(['Playfair Display', 'Inter', 'Geist']);
  });

  it('swaps the first family and keeps the fallbacks', () => {
    expect([withFamily("'Playfair Display', serif", 'Geist'), withFamily('Inter', 'Fira Code'), withFamily('Inter, sans-serif', 'Open Sans')]).toEqual(["'Geist', serif", "'Fira Code'", "'Open Sans', sans-serif"]);
  });
});
