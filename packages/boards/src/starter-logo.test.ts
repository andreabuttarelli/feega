import { describe, expect, it } from 'vitest';
import { logoShape } from './starter-logo';

const svg = (inside: string, box = '0 0 32 32') => `<svg viewBox="${box}">${inside}</svg>`;

describe('the mark on a post', () => {
  it('is a square svg with a shape of its own', () => {
    expect(logoShape(svg('<path d="M0 0h8v8z"/>'))).not.toBeNull();
  });

  it.each([
    ['fills the whole square, so its shape is lost', svg('<rect width="32" height="32"/><path d="M0 0h8v8z"/>')],
    ['is a word and not a mark', svg('<path d="M0 0h8v8z"/>', '0 0 120 30')],
    ['carries a script', svg('<script>1</script>')],
    ['loads something else', svg('<image href="https://x.test/a.png"/>')]
  ])('is left out when it %s', (_why, text) => {
    expect(logoShape(text)).toBeNull();
  });
});
