import { describe, expect, it } from 'vitest';
import { controlsByName, controlsOf } from './component-props.ts';
import { hintsOf, withHints } from './jsdoc-hints.ts';
import { ADAPTERS, MountFramework } from './mount-adapters.ts';
import { PropKind, type PropControl } from './prop-model.ts';

const find = (controls: PropControl[] | null, name: string) => controls?.find((control) => control.name === name);

const REACT = `
type Props = {
  /**
   * How full the bar is.
   * @min 10
   * @max 90
   * @step 5
   * @unit %
   */
  fill: number;
  /** @control color */
  accent: string;
  /** @control image */
  cover: string;
  /** @control slider */
  gain: number;
  /** @control textarea */
  note: string;
  /** @label Headline text */
  title: string;
  /** @hidden */
  internal: string;
  plain: string;
  /** @control nonsense */
  odd: string;
};
export function Bar(props: Props) { return <i />; }
`;

describe('hintsOf', () => {
  it('reads tags of the comment right before a member', () => {
    expect(hintsOf(REACT).get('fill')).toMatchObject({ min: 10, max: 90, step: 5, unit: '%' });
  });

  it('reads several tags written on one line', () => {
    expect(hintsOf('type P = {\n  /** @control slider @min 8 @max 40 @unit px */\n  radius: number;\n};').get('radius')).toMatchObject({ control: 'slider', min: 8, max: 40, unit: 'px' });
  });

  it('ignores members without a comment', () => {
    expect(hintsOf(REACT).has('plain')).toBe(false);
  });

  it('ignores plain block comments', () => {
    expect(hintsOf('type P = {\n  /* @hidden */\n  a: string;\n};').has('a')).toBe(false);
  });
});

describe('withHints', () => {
  const controls = withHints(controlsOf(REACT, 'Bar.tsx', 'Bar'), REACT);

  it('sets min, max, step and unit', () => {
    expect(find(controls, 'fill')).toMatchObject({ kind: PropKind.Number, min: 10, max: 90, step: 5, unit: '%' });
  });

  it('forces a colour control', () => {
    expect(find(controls, 'accent')).toMatchObject({ kind: PropKind.Color });
  });

  it('forces an image control', () => {
    expect(find(controls, 'cover')).toMatchObject({ kind: PropKind.Image });
  });

  it('gives a slider a default range', () => {
    expect(find(controls, 'gain')).toMatchObject({ kind: PropKind.Number, min: 0, max: 100 });
  });

  it('turns textarea into multiline text', () => {
    expect(find(controls, 'note')).toMatchObject({ kind: PropKind.Text, multiline: true });
  });

  it('renames with a label', () => {
    expect(find(controls, 'title')).toMatchObject({ label: 'Headline text' });
  });

  it('marks a hidden prop', () => {
    expect(find(controls, 'internal')).toMatchObject({ hidden: true });
  });

  it('leaves an unhinted prop alone', () => {
    expect(find(controls, 'plain')).not.toHaveProperty('hidden');
  });

  it('ignores an unknown control name', () => {
    expect(find(controls, 'odd')).toMatchObject({ kind: PropKind.Text });
  });

  it('is applied by the next loader read', () => {
    expect(find(controlsByName(REACT, 'Bar.tsx')?.Bar ?? null, 'accent')).toMatchObject({ kind: PropKind.Color });
  });

  it('is applied by every adapter', () => {
    const code = '<script lang="ts">\n  type P = {\n    /** @control color */\n    tone: string;\n  };\n  let { tone }: P = $props();\n</script>\n<p>x</p>';
    const read = ADAPTERS[MountFramework.Svelte].controls(code, 'A.svelte', 'A', process.cwd());

    expect(find(read, 'tone')).toMatchObject({ kind: PropKind.Color });
  });
});
