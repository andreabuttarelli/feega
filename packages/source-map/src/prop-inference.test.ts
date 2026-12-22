import { describe, expect, it } from 'vitest';
import { PropKind, TypeTag, controlOf, type PropControl, type PropType, type PropValue } from './prop-model.ts';

const STRING: PropType = { tag: TypeTag.String };
const NUMBER: PropType = { tag: TypeTag.Number };

type Case = { label: string; name: string; type: PropType; fallback?: PropValue; expected: Partial<PropControl> };

const control = ({ name, type, fallback }: Case) => controlOf({ name, optional: true, type, fallback });

const STRINGS: Case[] = [
  { label: 'plain text', name: 'title', type: STRING, expected: { kind: PropKind.Text } },
  { label: 'description is multiline', name: 'description', type: STRING, expected: { kind: PropKind.Text, multiline: true } },
  { label: 'body is multiline', name: 'body', type: STRING, expected: { kind: PropKind.Text, multiline: true } },
  { label: 'text is multiline', name: 'text', type: STRING, expected: { kind: PropKind.Text, multiline: true } },
  { label: 'color by name', name: 'color', type: STRING, expected: { kind: PropKind.Color } },
  { label: 'backgroundColor', name: 'backgroundColor', type: STRING, expected: { kind: PropKind.Color } },
  { label: 'bg', name: 'bg', type: STRING, expected: { kind: PropKind.Color } },
  { label: 'fill', name: 'fill', type: STRING, expected: { kind: PropKind.Color } },
  { label: 'stroke', name: 'stroke', type: STRING, expected: { kind: PropKind.Color } },
  { label: 'tint', name: 'tint', type: STRING, expected: { kind: PropKind.Color } },
  { label: 'a hex default', name: 'accent', type: STRING, fallback: '#ff0000', expected: { kind: PropKind.Color } },
  { label: 'an rgb default', name: 'accent', type: STRING, fallback: 'rgb(1, 2, 3)', expected: { kind: PropKind.Color } },
  { label: 'src is an image', name: 'src', type: STRING, expected: { kind: PropKind.Image } },
  { label: 'image', name: 'image', type: STRING, expected: { kind: PropKind.Image } },
  { label: 'avatar', name: 'avatar', type: STRING, expected: { kind: PropKind.Image } },
  { label: 'logo', name: 'logo', type: STRING, expected: { kind: PropKind.Image } },
  { label: 'poster', name: 'poster', type: STRING, expected: { kind: PropKind.Image } },
  { label: 'imageUrl beats link', name: 'imageUrl', type: STRING, expected: { kind: PropKind.Image } },
  { label: 'href is a link', name: 'href', type: STRING, expected: { kind: PropKind.Link } },
  { label: 'url is a link', name: 'url', type: STRING, expected: { kind: PropKind.Link } },
  { label: 'to is a link', name: 'to', type: STRING, expected: { kind: PropKind.Link } },
  { label: 'fontFamily is a font', name: 'fontFamily', type: STRING, expected: { kind: PropKind.Font } },
  { label: 'a name is not a link', name: 'tooltip', type: STRING, expected: { kind: PropKind.Text } }
];

const NUMBERS: Case[] = [
  { label: 'plain number', name: 'count', type: NUMBER, expected: { kind: PropKind.Number } },
  { label: 'opacity is 0 to 1', name: 'opacity', type: NUMBER, expected: { kind: PropKind.Number, min: 0, max: 1, step: 0.01 } },
  { label: 'progress is 0 to 100 percent', name: 'progress', type: NUMBER, expected: { kind: PropKind.Number, min: 0, max: 100, unit: '%' } },
  { label: 'width is px', name: 'width', type: NUMBER, expected: { kind: PropKind.Number, unit: 'px' } },
  { label: 'borderRadius is px', name: 'borderRadius', type: NUMBER, expected: { kind: PropKind.Number, unit: 'px' } },
  { label: 'duration is ms', name: 'duration', type: NUMBER, expected: { kind: PropKind.Number, unit: 'ms' } },
  { label: 'delay is ms', name: 'delay', type: NUMBER, expected: { kind: PropKind.Number, unit: 'ms' } }
];

describe('inference registry', () => {
  it.each([...STRINGS, ...NUMBERS])('maps $label', (entry) => {
    expect(control(entry)).toMatchObject(entry.expected);
  });

  it('keeps a plain string free of extras', () => {
    expect(control(STRINGS[0])).not.toHaveProperty('multiline');
  });

  it('keeps a plain number free of extras', () => {
    expect(control(NUMBERS[0])).not.toHaveProperty('unit');
  });

  it('does not turn a boolean named color into a picker', () => {
    expect(controlOf({ name: 'color', optional: true, type: { tag: TypeTag.Boolean } })).toMatchObject({ kind: PropKind.Toggle });
  });

  it('keeps a literal union as a select even when named src', () => {
    const union: PropType = { tag: TypeTag.Union, members: [{ tag: TypeTag.Literal, literal: 'a' }, { tag: TypeTag.Literal, literal: 'b' }] };

    expect(controlOf({ name: 'src', optional: true, type: union })).toMatchObject({ kind: PropKind.Select });
  });
});
