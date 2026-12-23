import { describe, expect, it } from 'vitest';
import { Kind } from '../../../live-edit/src/import-kinds';
import { lookFromTokens } from './figma-look';
import { Brief, CLEAN } from './fixtures';

const base = CLEAN[Brief.Site];

describe('a look read from Figma tokens', () => {
  it('takes colours, fonts and radius from the file', () => {
    const { look, found } = lookFromTokens(
      [
        { name: 'color/background', kind: Kind.Color, value: '#f4f4f0' },
        { name: 'color/primary', kind: Kind.Color, value: '#004dff' },
        { name: 'font/heading', kind: Kind.Font, value: 'Fraunces, serif' },
        { name: 'font/body', kind: Kind.Font, value: 'Inter' },
        { name: 'radius/md', kind: Kind.Radius, value: '12px' }
      ],
      base
    );
    expect(look.palette.page).toBe('#f4f4f0');
    expect(look.palette.accent).toBe('#004dff');
    expect(look.display).toBe('Fraunces');
    expect(look.body).toBe('Inter');
    expect(look.radius).toBe(12);
    expect(found).toContain('Corner radius 12');
  });

  it('says plainly what the file does not have', () => {
    const { look, missing } = lookFromTokens([], base);
    expect(look.palette).toEqual(base.palette);
    expect(missing).toContain('No shadows in the file');
    expect(missing).toContain('Components come later');
  });
});
