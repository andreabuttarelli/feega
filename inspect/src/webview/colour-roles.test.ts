import { describe, expect, it } from 'vitest';
import { colourTitle } from './fill-titles';
import { tokenNamed } from './colour-theme';
import { textFillCss, textFillRefusal, textFillWrites } from './text-fill';
import { FillKind, newFill } from './fills';
import { Kind, TILE_LABEL, Tile, labelOf, tileLabelOf } from './phone-element';
import { ROWS } from './controls';

const row = (name: string) => ROWS.find((one) => one.name === name)!;

describe('colourTitle', () => {
  it('names which colour a picker is changing', () => {
    expect(colourTitle('color')).toBe('Text colour');
    expect(colourTitle('fill')).toBe('Background');
    expect(colourTitle('border-color')).toBe('Border colour');
    expect(colourTitle('icon-colour')).toBe('Icon colour');
    expect(colourTitle('icon-fill')).toBe('Icon fill');
    expect(colourTitle('icon-stroke')).toBe('Icon stroke');
  });

  it('falls back to the row label for a colour it does not know', () => {
    expect(colourTitle('caret-color')).toBe('');
  });

  it('never gives two colours of one element the same name', () => {
    const names = ['color', 'fill', 'border-color', 'outline-color'].map(colourTitle);

    expect(new Set(names).size).toBe(names.length);
  });
});

describe('the phone says what a colour colours', () => {
  it('has no bare colour label', () => {
    expect(Object.values(TILE_LABEL)).not.toContain('colour');
    expect(['color', 'fill', 'icon-colour', 'border-color'].map((name) => labelOf(row(name)))).not.toContain('colour');
  });

  it('names the colour tile after the row it writes', () => {
    expect(tileLabelOf(Tile.Colour, Kind.Heading)).toBe('text colour');
    expect(tileLabelOf(Tile.Colour, Kind.Link)).toBe('text colour');
    expect(tileLabelOf(Tile.Colour, Kind.Button)).toBe('background');
    expect(tileLabelOf(Tile.Colour, Kind.Box)).toBe('background');
    expect(tileLabelOf(Tile.Colour, Kind.Icon)).toBe('icon colour');
    expect(tileLabelOf(Tile.Background, Kind.Heading)).toBe('background');
  });
});

describe('tokenNamed', () => {
  const tokens = [
    { name: '--color-brand', value: '#ff5100' },
    { name: '--color-ink', value: 'rgb(10, 10, 10)' }
  ];

  it('gives the project name of a colour that is a token', () => {
    expect(tokenNamed('#ff5100', tokens)?.name).toBe('--color-brand');
    expect(tokenNamed('rgb(255, 81, 0)', tokens)?.name).toBe('--color-brand');
    expect(tokenNamed('#0a0a0a', tokens)?.name).toBe('--color-ink');
  });

  it('gives nothing for a colour the project does not name', () => {
    expect(tokenNamed('#123456', tokens)).toBeNull();
    expect(tokenNamed('', tokens)).toBeNull();
  });
});

const solid = (colour: string) => [{ ...newFill(FillKind.Solid), colour }] as ReturnType<typeof newFill>[];

describe('text colour never reaches the background', () => {
  const box = { color: 'rgb(255, 255, 255)', 'background-color': 'rgb(0, 0, 255)', 'background-image': 'none' };

  it('a solid text colour over a coloured box writes the colour slot only', () => {
    const css = textFillCss(solid('#ff0000'), box);

    expect(textFillWrites(css, box)).toEqual([['color', '#ff0000']]);
  });

  it('a solid text colour on a gradient text drops the gradient and the clip, and keeps nothing of the box', () => {
    const clipped = { color: 'rgba(0, 0, 0, 0)', 'background-clip': 'text', 'background-image': 'linear-gradient(90deg, red, blue)', 'background-color': 'rgba(0, 0, 0, 0)' };
    const names = textFillWrites(textFillCss(solid('#ff0000'), clipped), clipped).map(([name]) => name);

    expect(names).toEqual(expect.arrayContaining(['color', 'fill-image', 'text-clip']));
  });

  it('a gradient text over a coloured box is refused, the box keeps its colour', () => {
    expect(textFillRefusal(box, [newFill(FillKind.Linear)])).not.toBeNull();
  });
});
