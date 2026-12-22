import { describe, expect, it } from 'vitest';
import { addVariant, blankComponent, parseComponent, removeVariant, serializeComponent, setVariantProps, suggestVariants, withWidth, type Suggestable } from './component';

const button = blankComponent('src/components/Button.tsx', 'Button');

describe('component item file', () => {
  it('starts with one variant named Default', () => {
    expect(button).toEqual({ file: 'src/components/Button.tsx', export: 'Button', variants: [{ name: 'Default', props: {} }] });
  });

  it('survives a round trip', () => {
    const spec = withWidth(setVariantProps(button, 0, { size: 'sm' }), 320);

    expect(parseComponent(serializeComponent(spec))).toEqual(spec);
  });

  it.each([
    ['not json', 'nope'],
    ['no file', '{"export":"Button","variants":[{"name":"A","props":{}}]}'],
    ['file outside the project', '{"file":"../x.tsx","export":"B","variants":[{"name":"A","props":{}}]}'],
    ['absolute file', '{"file":"/etc/x.tsx","export":"B","variants":[{"name":"A","props":{}}]}'],
    ['no variants', '{"file":"a.tsx","export":"B","variants":[]}'],
    ['props that are not an object', '{"file":"a.tsx","export":"B","variants":[{"name":"A","props":[1]}]}']
  ])('rejects %s', (_, text) => {
    expect(parseComponent(text)).toBeNull();
  });

  it('drops a width that is not a positive number', () => {
    expect(parseComponent('{"file":"a.tsx","export":"B","width":-4,"variants":[{"name":"A","props":{}}]}')?.width).toBeUndefined();
  });

  it('keeps the export empty for a default export', () => {
    expect(parseComponent('{"file":"a.tsx","variants":[{"name":"A","props":{}}]}')?.export).toBe('');
  });
});

describe('variant edits', () => {
  it('duplicates a variant with its props and a name that is free', () => {
    const once = addVariant(setVariantProps(button, 0, { size: 'sm' }), 0);
    const twice = addVariant(once, 0);

    expect(once.variants.map((one) => one.name)).toEqual(['Default', 'Default 2']);
    expect(twice.variants.map((one) => one.name)).toEqual(['Default', 'Default 2', 'Default 3']);
    expect(twice.variants[2].props).toEqual({ size: 'sm' });
  });

  it('changes the props of one variant only', () => {
    const two = addVariant(button, 0);
    const changed = setVariantProps(two, 1, { disabled: true });

    expect(changed.variants[0].props).toEqual({});
    expect(changed.variants[1].props).toEqual({ disabled: true });
  });

  it('never removes the last variant', () => {
    expect(removeVariant(button, 0)).toBe(button);
    expect(removeVariant(addVariant(button, 0), 0).variants.map((one) => one.name)).toEqual(['Default 2']);
  });
});

const select = (name: string, options: string[], fallback?: string): Suggestable => ({ name, kind: 'select', options, ...(fallback && { default: fallback }) });

describe('suggested variants', () => {
  it('makes one variant per option of an enum', () => {
    const made = suggestVariants([select('variant', ['primary', 'secondary', 'ghost'], 'primary')]);

    expect(made.map((one) => one.props)).toEqual([{ variant: 'primary' }, { variant: 'secondary' }, { variant: 'ghost' }]);
    expect(made.map((one) => one.name)).toEqual(['Primary', 'Secondary', 'Ghost']);
  });

  it('makes a variant for the other side of each boolean', () => {
    const made = suggestVariants([{ name: 'disabled', kind: 'toggle' }, { name: 'loading', kind: 'toggle', default: true }]);

    expect(made).toEqual([
      { name: 'Default', props: {} },
      { name: 'Disabled', props: { disabled: true } },
      { name: 'Not loading', props: { loading: false } }
    ]);
  });

  it('puts the default first and lists sizes in a natural order', () => {
    const made = suggestVariants([select('size', ['lg', 'sm', 'md', 'xs'], 'md')]);

    expect(made.map((one) => one.props.size)).toEqual(['md', 'xs', 'sm', 'lg']);
  });

  it('ignores props that are not an enum or a boolean', () => {
    expect(suggestVariants([{ name: 'label', kind: 'text' }, { name: 'onClick', kind: 'callback' }])).toEqual([{ name: 'Default', props: {} }]);
  });

  it('caps the list so a board stays readable', () => {
    const many = suggestVariants([select('a', ['1', '2', '3', '4']), select('b', ['1', '2', '3', '4']), { name: 'c', kind: 'toggle' }]);

    expect(many.length).toBeLessThanOrEqual(8);
    expect(many[0].props).toEqual({ a: '1' });
  });
});
