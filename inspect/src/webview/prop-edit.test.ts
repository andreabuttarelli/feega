import { describe, expect, it } from 'vitest';
import { ControlKind, type PropControl } from './prop-controls';
import { blankOf, clamped, moveItem, scrubbed, stepOf, withField, withItem, withoutItem } from './prop-edit';

const control = (extra: Partial<PropControl> & { kind: ControlKind }): PropControl => ({ name: 'prop', ...extra });

describe('list edits', () => {
  it('moves an item forward', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });

  it('moves an item back', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });

  it('ignores a move out of range', () => {
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });

  it('replaces one item', () => {
    expect(withItem([1, 2, 3], 1, 9)).toEqual([1, 9, 3]);
  });

  it('removes one item', () => {
    expect(withoutItem([1, 2, 3], 1)).toEqual([1, 3]);
  });
});

describe('object edits', () => {
  it('sets a field and keeps the others', () => {
    expect(withField({ a: 1, b: 2 }, 'b', 5)).toEqual({ a: 1, b: 5 });
  });

  it('drops a field set to undefined', () => {
    expect(withField({ a: 1, b: 2 }, 'b', undefined)).toEqual({ a: 1 });
  });

  it('starts from nothing', () => {
    expect(withField(undefined, 'a', 1)).toEqual({ a: 1 });
  });
});

describe('blankOf', () => {
  it.each([
    ['text', control({ kind: ControlKind.Text }), ''],
    ['number', control({ kind: ControlKind.Number }), 0],
    ['ranged number', control({ kind: ControlKind.Number, min: 3, max: 9 }), 3],
    ['toggle', control({ kind: ControlKind.Toggle }), false],
    ['select', control({ kind: ControlKind.Select, options: ['x', 'y'] }), 'x'],
    ['colour', control({ kind: ControlKind.Color }), '#000000'],
    ['array', control({ kind: ControlKind.Array }), []],
    ['default', control({ kind: ControlKind.Text, default: 'hey' }), 'hey']
  ])('gives a new %s item a value', (_label, c, expected) => {
    expect(blankOf(c)).toEqual(expected);
  });

  it('builds every field of an object item', () => {
    const item = control({ kind: ControlKind.Object, fields: [{ name: 'id', kind: ControlKind.Number }, { name: 'label', kind: ControlKind.Text }] });

    expect(blankOf(item)).toEqual({ id: 0, label: '' });
  });
});

describe('numbers', () => {
  it('steps by the declared step', () => {
    expect(stepOf(control({ kind: ControlKind.Number, step: 0.5 }))).toBe(0.5);
  });

  it('steps by one without a step', () => {
    expect(stepOf(control({ kind: ControlKind.Number }))).toBe(1);
  });

  it('steps by a hundredth over a unit range', () => {
    expect(stepOf(control({ kind: ControlKind.Number, min: 0, max: 1 }))).toBe(0.01);
  });

  it('clamps into the range', () => {
    expect(clamped(control({ kind: ControlKind.Number, min: 0, max: 10 }), 14)).toBe(10);
    expect(clamped(control({ kind: ControlKind.Number, min: 0, max: 10 }), -2)).toBe(0);
  });

  it('leaves an open range alone', () => {
    expect(clamped(control({ kind: ControlKind.Number }), -400)).toBe(-400);
  });

  it('scrubs by the step per pixel and rounds away float noise', () => {
    expect(scrubbed(control({ kind: ControlKind.Number, step: 0.1 }), 0.2, 1)).toBe(0.3);
  });

  it('scrubs inside the range', () => {
    expect(scrubbed(control({ kind: ControlKind.Number, min: 0, max: 5 }), 4, 10)).toBe(5);
  });
});
