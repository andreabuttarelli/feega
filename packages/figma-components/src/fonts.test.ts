import { describe, expect, it } from 'vitest';
import { fontFamily } from './safe';

describe('the family a Figma text names', () => {
  it('keeps the name first and falls back to sans for a plain name', () => {
    expect(fontFamily('Wanted Sans')).toBe('"Wanted Sans", sans-serif');
  });

  it('falls back to the system sans for SF Pro', () => {
    expect(fontFamily('SF Pro')).toBe('"SF Pro", system-ui, sans-serif');
  });

  it('falls back to a serif for a serif name', () => {
    expect(fontFamily('Times New Roman')).toBe('"Times New Roman", serif');
    expect(fontFamily('Source Serif Pro')).toBe('"Source Serif Pro", serif');
  });

  it('falls back to monospace for a mono name', () => {
    expect(fontFamily('JetBrains Mono')).toBe('"JetBrains Mono", ui-monospace, monospace');
  });

  it('refuses a name that could break out of the declaration', () => {
    expect(fontFamily('x"; background: url(//evil)')).toBeNull();
  });
});
