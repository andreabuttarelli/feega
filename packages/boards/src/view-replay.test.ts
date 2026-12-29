import { expect, it } from 'vitest';
import { ViewStepKind, type ViewStep } from './view';
import { Held, holdOf } from './view-replay';

const link = true as const;

it.each<[string, { link?: true }, Held | null]>([
  ['Order', { link }, null],
  ['Order history', { link }, null],
  ['Order', {}, Held.Destructive],
  ['Order now', { link }, Held.Destructive],
  ['Place order', { link }, Held.Destructive],
  ['Order $12.00', { link }, Held.Destructive],
  ['Delete account', { link }, Held.Destructive],
  ['Unsubscribe', { link }, Held.Destructive]
])('a click on %s %j is held as %s', (name, extra, held) => {
  const step: ViewStep = { kind: ViewStepKind.Click, label: `Click '${name}'`, src: null, ...extra };

  expect(holdOf(step)).toBe(held);
});
