import { ControlKind, type PropControl } from './prop-controls';

export enum Widget {
  Text = 'text',
  Textarea = 'textarea',
  Stepper = 'stepper',
  Slider = 'slider',
  Toggle = 'toggle',
  Segmented = 'segmented',
  Dropdown = 'dropdown',
  Swatch = 'swatch',
  Image = 'image',
  Link = 'link',
  Font = 'font',
  Date = 'date',
  List = 'list',
  Group = 'group',
  Json = 'json',
  Content = 'content',
  Code = 'code'
}

export const SEGMENT_MAX = 4;

type Rule = { applies: (control: PropControl) => boolean; widget: Widget };

const isKind = (kind: ControlKind) => (control: PropControl) => control.kind === kind;
const optionCount = (control: PropControl) => control.options?.length ?? 0;
const allNumbers = (control: PropControl) => (control.options ?? []).every((option) => typeof option === 'number');
const hasRange = (control: PropControl) => control.min !== undefined && control.max !== undefined;

const RULES: Rule[] = [
  { applies: (c) => c.kind === ControlKind.Select && allNumbers(c) && optionCount(c) > SEGMENT_MAX, widget: Widget.Slider },
  { applies: (c) => c.kind === ControlKind.Select && optionCount(c) <= SEGMENT_MAX, widget: Widget.Segmented },
  { applies: isKind(ControlKind.Select), widget: Widget.Dropdown },
  { applies: (c) => c.kind === ControlKind.Number && hasRange(c), widget: Widget.Slider },
  { applies: isKind(ControlKind.Number), widget: Widget.Stepper },
  { applies: (c) => c.kind === ControlKind.Text && c.multiline === true, widget: Widget.Textarea },
  { applies: isKind(ControlKind.Text), widget: Widget.Text },
  { applies: isKind(ControlKind.Toggle), widget: Widget.Toggle },
  { applies: isKind(ControlKind.Color), widget: Widget.Swatch },
  { applies: isKind(ControlKind.Image), widget: Widget.Image },
  { applies: isKind(ControlKind.Link), widget: Widget.Link },
  { applies: isKind(ControlKind.Font), widget: Widget.Font },
  { applies: isKind(ControlKind.Date), widget: Widget.Date },
  { applies: (c) => c.kind === ControlKind.Array && c.item !== undefined, widget: Widget.List },
  { applies: (c) => c.kind === ControlKind.Object && (c.fields?.length ?? 0) > 0, widget: Widget.Group },
  { applies: (c) => c.kind === ControlKind.Array || c.kind === ControlKind.Object, widget: Widget.Json },
  { applies: isKind(ControlKind.Children), widget: Widget.Content }
];

export const widgetOf = (control: PropControl): Widget => RULES.find((rule) => rule.applies(control))?.widget ?? Widget.Code;

const isHandler = (control: PropControl) => control.kind === ControlKind.Callback;

export const shownControls = (controls: PropControl[]): PropControl[] => controls.filter((control) => !control.hidden && !isHandler(control));

export const handlersOf = (controls: PropControl[]): PropControl[] => controls.filter((control) => !control.hidden && isHandler(control));
