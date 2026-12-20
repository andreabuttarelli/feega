import { describe, expect, it } from 'vitest';
import { ControlKind, type PropControl } from './prop-controls';
import { Widget, shownControls, widgetOf, handlersOf } from './prop-widgets';

const control = (extra: Partial<PropControl> & { kind: ControlKind }): PropControl => ({ name: 'prop', ...extra });

const CASES: { label: string; control: PropControl; widget: Widget }[] = [
  { label: 'text', control: control({ kind: ControlKind.Text }), widget: Widget.Text },
  { label: 'multiline text', control: control({ kind: ControlKind.Text, multiline: true }), widget: Widget.Textarea },
  { label: 'number', control: control({ kind: ControlKind.Number }), widget: Widget.Stepper },
  { label: 'number with a range', control: control({ kind: ControlKind.Number, min: 0, max: 1 }), widget: Widget.Slider },
  { label: 'number with only a minimum', control: control({ kind: ControlKind.Number, min: 0 }), widget: Widget.Stepper },
  { label: 'toggle', control: control({ kind: ControlKind.Toggle }), widget: Widget.Toggle },
  { label: 'four options', control: control({ kind: ControlKind.Select, options: ['a', 'b', 'c', 'd'] }), widget: Widget.Segmented },
  { label: 'five options', control: control({ kind: ControlKind.Select, options: ['a', 'b', 'c', 'd', 'e'] }), widget: Widget.Dropdown },
  { label: 'two numeric options', control: control({ kind: ControlKind.Select, options: [1, 2] }), widget: Widget.Segmented },
  { label: 'many numeric options', control: control({ kind: ControlKind.Select, options: [1, 2, 3, 4, 5, 6] }), widget: Widget.Slider },
  { label: 'colour', control: control({ kind: ControlKind.Color }), widget: Widget.Swatch },
  { label: 'image', control: control({ kind: ControlKind.Image }), widget: Widget.Image },
  { label: 'link', control: control({ kind: ControlKind.Link }), widget: Widget.Link },
  { label: 'font', control: control({ kind: ControlKind.Font }), widget: Widget.Font },
  { label: 'date', control: control({ kind: ControlKind.Date }), widget: Widget.Date },
  { label: 'array with an item shape', control: control({ kind: ControlKind.Array, item: { name: 'item', kind: ControlKind.Text } }), widget: Widget.List },
  { label: 'array without a shape', control: control({ kind: ControlKind.Array }), widget: Widget.Json },
  { label: 'object with fields', control: control({ kind: ControlKind.Object, fields: [{ name: 'a', kind: ControlKind.Text }] }), widget: Widget.Group },
  { label: 'object without fields', control: control({ kind: ControlKind.Object }), widget: Widget.Json },
  { label: 'children', control: control({ kind: ControlKind.Children }), widget: Widget.Content },
  { label: 'element', control: control({ kind: ControlKind.Element }), widget: Widget.Code },
  { label: 'callback', control: control({ kind: ControlKind.Callback }), widget: Widget.Code }
];

describe('widgetOf', () => {
  it.each(CASES)('picks the right widget for $label', ({ control: c, widget }) => {
    expect(widgetOf(c)).toBe(widget);
  });
});

describe('shownControls', () => {
  const all: PropControl[] = [control({ name: 'a', kind: ControlKind.Text }), control({ name: 'b', kind: ControlKind.Text, hidden: true }), control({ name: 'onPick', kind: ControlKind.Callback })];

  it('drops hidden props and handlers', () => {
    expect(shownControls(all).map((c) => c.name)).toEqual(['a']);
  });

  it('lists handlers apart, skipping hidden ones', () => {
    expect(handlersOf([...all, control({ name: 'onHide', kind: ControlKind.Callback, hidden: true })]).map((c) => c.name)).toEqual(['onPick']);
  });
});
