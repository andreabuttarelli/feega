import { describe, expect, it } from 'vitest';
import { componentUrlOf, inScope, missingOn, type ComponentCompare } from './compare-component';

const showcase: ComponentCompare = { file: 'src/Showcase.tsx', name: 'Showcase', props: { tone: 'dark' }, variants: [] };

describe('componentUrlOf', () => {
  it('mounts the component alone, with the page bridge, and the shared props on the side preview', () => {
    const url = new URL(componentUrlOf('http://localhost:5173/', showcase, { tone: 'light' }));

    expect(url.pathname).toBe('/__feega/mount');
    expect(url.searchParams.get('file')).toBe('src/Showcase.tsx');
    expect(url.searchParams.get('name')).toBe('Showcase');
    expect(JSON.parse(url.searchParams.get('props')!)).toEqual({ tone: 'light' });
    expect(url.searchParams.get('fit')).toBe('1');
    expect(url.searchParams.get('live')).toBe('1');
  });

  it('is empty while the side has no preview', () => {
    expect(componentUrlOf(undefined, showcase, {})).toBe('');
  });
});

describe('inScope', () => {
  const files = [{ path: 'src/Showcase.tsx' }, { path: 'src/App.tsx' }, { path: 'src/tone.ts' }];

  it('keeps only the component file and what it imports, on either side', () => {
    expect(inScope(files, [['src/Showcase.tsx'], ['src/Showcase.tsx', 'src/tone.ts']]).map((file) => file.path)).toEqual(['src/Showcase.tsx', 'src/tone.ts']);
  });
});

describe('missingOn', () => {
  it('is true only once the scope arrived and is empty', () => {
    expect(missingOn(undefined)).toBe(false);
    expect(missingOn([])).toBe(true);
    expect(missingOn(['src/Showcase.tsx'])).toBe(false);
  });
});
