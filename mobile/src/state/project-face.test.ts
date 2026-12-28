import { describe, expect, it } from 'vitest';
import { FACE_COLORS, FEEGO_COLOR, whiteContrast } from './face-colors';
import { SHAPE_IDS } from './face-shapes';
import { textureOf } from './face-texture';
import { withLooks } from './project-face';

const NAMES = ['shop', 'atlas-docs', 'journal', 'studio-pages', 'notes-app', 'docs-site', 'landing-kit', 'feega-site', 'mail', 'blog'];
const MIN_CONTRAST = 2.5;
const MANY = Array.from({ length: 60 }, (_, at) => `p${String(at).padStart(2, '0')}`);

describe('withLooks', () => {
  it('keeps the look of every project already seen when a new one sorts first', () => {
    const before = withLooks({}, NAMES);
    const after = withLooks(before, ['aaa-new', ...NAMES]);

    NAMES.forEach((name) => expect(after[name]).toEqual(before[name]));
    expect(after['aaa-new']).toBeDefined();
  });

  it('gives a project its look once, however many times it is asked', () => {
    const once = withLooks({}, NAMES);

    expect(withLooks(once, NAMES)).toEqual(once);
  });

  it('never gives sorted neighbours the same shape or colour while projects arrive one by one', () => {
    const looks = MANY.reduce((seen, name) => withLooks(seen, [name]), {} as ReturnType<typeof withLooks>);
    const ordered = Object.keys(looks).sort();

    ordered.slice(1).forEach((name, at) => {
      expect(looks[name].shape).not.toBe(looks[ordered[at]].shape);
      expect(looks[name].color).not.toBe(looks[ordered[at]].color);
    });
  });

  it('uses every shape and colour before repeating one', () => {
    const looks = Object.values(withLooks({}, MANY.slice(0, SHAPE_IDS.length)));

    expect(new Set(looks.map((look) => look.shape)).size).toBe(SHAPE_IDS.length);
    expect(new Set(looks.map((look) => look.color)).size).toBe(FACE_COLORS.length);
  });

  it('never gives a project the blue circle that belongs to Feego', () => {
    const looks = Object.values(withLooks({}, MANY));

    expect(looks.some((look) => SHAPE_IDS[look.shape] === 'circle' && look.color === FEEGO_COLOR)).toBe(false);
  });
});

describe('face colours', () => {
  it('keeps white readable on every base colour', () => {
    FACE_COLORS.forEach((color) => expect(whiteContrast(color.base)).toBeGreaterThanOrEqual(MIN_CONTRAST));
  });
});

describe('textureOf', () => {
  it('reuses the same texture for the same colour, size and seed', () => {
    expect(textureOf(FACE_COLORS[0], 20, 3)).toBe(textureOf(FACE_COLORS[0], 20, 3));
  });

  it('uses several shades so the gradient shows', () => {
    expect(textureOf(FACE_COLORS[0], 24, 1).shades.length).toBeGreaterThan(4);
  });
});
