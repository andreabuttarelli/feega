import { describe, expect, it } from 'vitest';
import { Ground, LEAST_CONTRAST, brandOf, contrastOf, postColours, rgbOf } from './post-palette';

const BRANDS = ['#ff5100', '#fdf3a8', '#111114', '#ffffff', 'var(--brand)', '#6d28d9', '#0b2a6b', 'hsl(160 72% 48%)', 'oklch(0.7 0.18 145)'];

const cases = BRANDS.flatMap((brand) => Object.values(Ground).map((ground): [string, Ground] => [brand, ground]));

describe('the colours of a post', () => {
  it.each(cases)('keep the title readable for %s on %s', (brand, ground) => {
    const { colours, ink } = postColours(brandOf(brand, [brand, '#ffffff']), ground);

    expect(contrastOf(colours[0], ink)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    colours.forEach((one) => expect(one).toMatch(/^#[0-9a-f]{6}$/));
  });

  it('use the brand itself as the ground, with white words on orange', () => {
    expect(postColours(brandOf('#ff5100', []), Ground.Brand)).toMatchObject({ colours: ['#ff5100', expect.any(String), expect.any(String), '#ffffff'], ink: '#ffffff' });
  });

  it('take a second colour of the project when it has one, and a near one when not', () => {
    const own = postColours(brandOf('#ff5100', ['#1f5bff']), Ground.Paper).colours[2];
    const near = postColours(brandOf('#ff5100', ['#ffffff']), Ground.Paper).colours[2];
    const [r, , b] = rgbOf(own)!;
    const [warm, , cold] = rgbOf(near)!;

    expect(b).toBeGreaterThan(r);
    expect(warm).toBeGreaterThan(cold);
  });

  it('stay black and white when no colour is found', () => {
    expect(brandOf('var(--brand)', ['#ffffff', '#111111', 'nonsense'])).toBeNull();
  });
});
