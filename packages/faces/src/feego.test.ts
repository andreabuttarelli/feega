import { describe, expect, it } from 'vitest';
import { FACE_COLORS, colorOf } from './colors';
import { DEFAULT_FEEGO, FEEGO_FACES, parseFeego } from './feego';

describe('the Feego of a project', () => {
  it('is the blue circle with two pill eyes until someone changes it', () => {
    expect(DEFAULT_FEEGO).toEqual({ shape: 'circle', color: '#2b5cff', face: 'classic' });
    expect(parseFeego(null)).toEqual(DEFAULT_FEEGO);
  });

  it('keeps what it knows and falls back field by field', () => {
    expect(parseFeego({ shape: 'flower', color: '#ff5100', face: 'wink' })).toEqual({ shape: 'flower', color: '#ff5100', face: 'wink' });
    expect(parseFeego({ shape: 'blob', color: '#8b5cf6', face: 'wink' })).toEqual({ ...DEFAULT_FEEGO, face: 'wink' });
    expect(parseFeego('nonsense')).toEqual(DEFAULT_FEEGO);
  });

  it('draws the fourteen faces and the classic one', () => {
    expect(Object.keys(FEEGO_FACES)).toHaveLength(15);
  });

  it('reads a colour saved by the old avatars as one of the brand ramps', () => {
    expect(colorOf('#f97316').base).toBe('#ff5100');
    expect(colorOf('#2b5cff')).toBe(FACE_COLORS[1]);
    expect(colorOf('nope').base).toBe('#2b5cff');
  });
});
