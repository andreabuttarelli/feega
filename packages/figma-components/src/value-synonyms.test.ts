import { describe, expect, it } from 'vitest';
import { suggestMapping } from './match';
import { PropKind, type DesignComponent } from './tree';

const design = { id: '1', name: 'Action', props: [{ key: 'type', kind: PropKind.Variant, options: ['primary', 'secondary', 'Large'], default: 'primary' }] } as unknown as DesignComponent;

describe('values that mean the same thing', () => {
  it('primary is main and secondary is quiet without asking', () => {
    const mine = { name: 'Action', file: 'Action.svelte', props: [{ key: 'intent', options: ['main', 'quiet', 'large'] }] };
    const [suggestion] = suggestMapping(design, mine)!;

    expect(suggestion?.values).toEqual({ primary: 'main', secondary: 'quiet', Large: 'large' });
  });

  it('orange is amber when the rendered fills agree', () => {
    const fillOf = (hex: string) => ({ values: {}, root: { decls: [['background-color', { literal: hex }]] } });
    const tone = { id: '2', name: 'Avatar', props: [{ key: 'tone', kind: PropKind.Variant, options: ['blue', 'orange'], default: 'blue' }], variants: [{ ...fillOf('#1d4ed8'), values: { tone: 'blue' } }, { ...fillOf('#ea580c'), values: { tone: 'orange' } }] } as unknown as DesignComponent;
    const mine = { name: 'Avatar', file: 'Avatar.svelte', props: [{ key: 'tone', options: ['blue', 'amber'] }] };
    const [suggestion] = suggestMapping(tone, mine)!;

    expect(suggestion?.values).toEqual({ blue: 'blue', orange: 'amber' });
  });

  it('leaves a value alone when no remaining option is a colour near it', () => {
    const tone = { id: '3', name: 'Avatar', props: [{ key: 'tone', kind: PropKind.Variant, options: ['orange'], default: 'orange' }], variants: [{ values: { tone: 'orange' }, root: { decls: [['background-color', { literal: '#ea580c' }]] } }] } as unknown as DesignComponent;
    const mine = { name: 'Avatar', file: 'Avatar.svelte', props: [{ key: 'tone', options: ['calm', 'loud'] }] };
    const [suggestion] = suggestMapping(tone, mine)!;

    expect(suggestion?.values).toEqual({});
  });
});
