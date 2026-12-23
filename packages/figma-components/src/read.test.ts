import { describe, expect, it } from 'vitest';
import { designSystem, messyFile } from './fixtures';
import { readFigmaFile } from './read';
import { NodeKind, PropKind } from './tree';

const named = (name: string) => readFigmaFile(designSystem()).components.find((component) => component.name === name)!;

describe('reading a Figma file keeps components', () => {
  it('a component set keeps variant, text, boolean and swap properties', () => {
    const button = named('Button');

    expect(button.props.map(({ key, kind }) => [key, kind])).toEqual([
      ['variant', PropKind.Variant],
      ['state', PropKind.Variant],
      ['label', PropKind.Text],
      ['showIcon', PropKind.Boolean],
      ['icon', PropKind.Swap]
    ]);
    expect(button.props[0]!.options).toEqual(['primary', 'secondary']);
    expect(button.variants).toHaveLength(8);
    expect(button.variants[0]!.values).toEqual({ variant: 'primary', state: 'default' });
  });

  it('property references become bindings on the nodes', () => {
    const [icon, label] = named('Button').variants[0]!.root.children;

    expect(icon).toMatchObject({ kind: NodeKind.Slot, prop: 'icon', shownBy: 'showIcon' });
    expect(label).toMatchObject({ kind: NodeKind.Text, textBy: 'label' });
  });

  it('an instance points at the component set and keeps its overrides', () => {
    const [, instance] = named('Card').variants[0]!.root.children;

    expect(instance).toMatchObject({ kind: NodeKind.Instance, componentId: '1:1', props: { variant: 'primary', label: 'Buy now', showIcon: true }, swaps: { icon: '3:1' } });
  });

  it('a style or variable binding is kept as a token reference', () => {
    const decls = named('Button').variants[0]!.root.decls;

    expect(decls.find(([property]) => property === 'background-color')![1]).toEqual({ literal: '#1d4ed8', ref: 'Primary/500' });
  });

  it('auto layout becomes flex without absolute positions', () => {
    const properties = named('Card').variants[0]!.root.decls.map(([property]) => property);

    expect(properties).toContain('display');
    expect(properties).not.toContain('position');
  });
});

describe('a messy file', () => {
  const messy = readFigmaFile(messyFile());
  const toggle = messy.components.find((component) => component.name === 'Toggle')!;

  it('a set with 24 variants and 3 stray ones keeps 24 unique combinations', () => {
    expect(toggle.variants).toHaveLength(24);
    expect(new Set(toggle.variants.map((variant) => JSON.stringify(variant.values))).size).toBe(toggle.variants.length);
  });

  it('inconsistent names normalise to one axis and option set', () => {
    expect(toggle.props.find((prop) => prop.key === 'size')!.options).toEqual(['small', 'medium', 'large']);
  });

  it('reports what it could not map', () => {
    expect(messy.warnings.join('\n')).toMatch(/axis "colour"/);
    expect(messy.warnings.join('\n')).toMatch(/does not set State/);
    expect(messy.warnings.join('\n')).toMatch(/repeats an earlier combination/);
    expect(messy.warnings.join('\n')).toMatch(/Badge: "Badge" has no auto layout/);
    expect(messy.warnings.join('\n')).toMatch(/Button" looks like a detached/);
  });

  it('missing auto layout falls back to absolute positions, hidden layers are dropped', () => {
    const badge = messy.components.find((component) => component.name === 'Badge')!.variants[0]!.root;
    const panel = messy.components.find((component) => component.name === 'Panel')!.variants[0]!.root;

    expect(badge.children[0]!).toMatchObject({ decls: expect.arrayContaining([['position', { literal: 'absolute' }]]) });
    expect(panel.children).toHaveLength(2);
  });
});
