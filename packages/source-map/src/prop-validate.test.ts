import { describe, expect, it } from 'vitest';
import { PropKind, type PropControl } from './prop-model.ts';
import { validProp } from './prop-validate.ts';

const control = (extra: Partial<PropControl> & { kind: PropKind }): PropControl => ({ name: 'prop', required: false, ...extra });

const GOOD: [string, PropControl, unknown, unknown][] = [
  ['text', control({ kind: PropKind.Text }), 'hi', 'hi'],
  ['colour', control({ kind: PropKind.Color }), '#fff', '#fff'],
  ['image url', control({ kind: PropKind.Image }), '/a.png', '/a.png'],
  ['link', control({ kind: PropKind.Link }), '/pricing', '/pricing'],
  ['font', control({ kind: PropKind.Font }), 'Inter', 'Inter'],
  ['number', control({ kind: PropKind.Number }), 3, 3],
  ['number in range', control({ kind: PropKind.Number, min: 0, max: 1 }), 0.5, 0.5],
  ['toggle', control({ kind: PropKind.Toggle }), false, false],
  ['option', control({ kind: PropKind.Select, options: ['a', 'b'] }), 'b', 'b'],
  ['numeric option', control({ kind: PropKind.Select, options: [1, 2] }), 2, 2],
  ['date from an iso string', control({ kind: PropKind.Date }), '2026-01-02', { $date: '2026-01-02T00:00:00.000Z' }],
  ['date from a marked value', control({ kind: PropKind.Date }), { $date: '2026-01-02T00:00:00.000Z' }, { $date: '2026-01-02T00:00:00.000Z' }],
  ['array of items', control({ kind: PropKind.Array, item: { name: 'item', kind: PropKind.Number, required: true } }), [1, 2], [1, 2]],
  ['plain array', control({ kind: PropKind.Array }), ['x', 1], ['x', 1]],
  ['object with fields', control({ kind: PropKind.Object, fields: [{ name: 'a', kind: PropKind.Text, required: true }] }), { a: 'x' }, { a: 'x' }],
  ['plain object', control({ kind: PropKind.Object }), { any: 1 }, { any: 1 }]
];

const BAD: [string, PropControl, unknown, RegExp][] = [
  ['text given a number', control({ kind: PropKind.Text }), 3, /text/i],
  ['number given a string', control({ kind: PropKind.Number }), '3', /number/i],
  ['number out of range', control({ kind: PropKind.Number, min: 0, max: 1 }), 2, /between 0 and 1/],
  ['number not finite', control({ kind: PropKind.Number }), Infinity, /number/i],
  ['toggle given text', control({ kind: PropKind.Toggle }), 'yes', /true or false/],
  ['option not offered', control({ kind: PropKind.Select, options: ['a', 'b'] }), 'c', /one of a, b/],
  ['date not a date', control({ kind: PropKind.Date }), 'tomorrow', /date/i],
  ['array given an object', control({ kind: PropKind.Array }), {}, /array/i],
  ['array with a bad item', control({ kind: PropKind.Array, item: { name: 'item', kind: PropKind.Number, required: true } }), [1, 'x'], /item 2/],
  ['object with an unknown field', control({ kind: PropKind.Object, fields: [{ name: 'a', kind: PropKind.Text, required: true }] }), { b: 1 }, /unknown field b/],
  ['object with a bad field', control({ kind: PropKind.Object, fields: [{ name: 'a', kind: PropKind.Text, required: true }] }), { a: 1 }, /a:/],
  ['children', control({ kind: PropKind.Children }), 'x', /code/],
  ['callback', control({ kind: PropKind.Callback }), 'x', /code/]
];

describe('validProp', () => {
  it.each(GOOD)('accepts %s', (_label, c, given, expected) => {
    expect(validProp(c, given)).toEqual({ ok: true, value: expected });
  });

  it.each(BAD)('refuses %s', (_label, c, given, reason) => {
    const out = validProp(c, given);

    expect(out.ok).toBe(false);
    expect(out.ok ? '' : out.reason).toMatch(reason);
  });
});
