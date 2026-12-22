import { describe, expect, it } from 'vitest';
import { seededProps } from './mount-adapters.ts';
import { PropKind, type PropControl } from './prop-model.ts';

const seed = (control: Partial<PropControl> & { name: string; kind: PropKind }) => seededProps([{ required: true, ...control }], {})[control.name];

describe('seededProps', () => {
  it('gives an image prop a url', () => {
    expect(seed({ name: 'src', kind: PropKind.Image })).toMatch(/^https:/);
  });

  it('gives a link prop a url', () => {
    expect(seed({ name: 'href', kind: PropKind.Link })).toMatch(/^https:/);
  });

  it('gives a font prop a family', () => {
    expect(typeof seed({ name: 'fontFamily', kind: PropKind.Font })).toBe('string');
  });

  it('starts a ranged number at its minimum', () => {
    expect(seed({ name: 'level', kind: PropKind.Number, min: 5, max: 9 })).toBe(5);
  });

  it('keeps zero when no minimum is known', () => {
    expect(seed({ name: 'count', kind: PropKind.Number })).toBe(0);
  });

  it('prefers the default over any seed', () => {
    expect(seed({ name: 'src', kind: PropKind.Image, default: '/a.png' })).toBe('/a.png');
  });
});
