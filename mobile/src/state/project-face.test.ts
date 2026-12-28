import { describe, expect, it } from 'vitest';
import { faceOf } from './project-face';

const NAMES = ['feega-site', 'shop', 'atlas-docs', 'journal', 'studio-pages', 'notes-app', 'docs-site', 'landing-kit'];

describe('faceOf', () => {
  it('gives a project the same face every time', () => {
    expect(faceOf('shop')).toEqual(faceOf('shop'));
  });

  it('tells apart the projects of one account', () => {
    const looks = new Set(NAMES.map((name) => JSON.stringify(faceOf(name))));

    expect(looks.size).toBeGreaterThanOrEqual(6);
  });

  it('gives a chat with no project a face too', () => {
    expect(faceOf('')).toEqual(faceOf(''));
  });
});
