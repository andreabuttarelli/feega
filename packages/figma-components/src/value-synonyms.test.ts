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
});
