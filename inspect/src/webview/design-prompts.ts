import type { Detached, Reference } from '@feega/live-edit/detached-buttons';
import type { Repeated } from '@feega/live-edit/unlinked-text';

const placeOf = (d: { file: string; line: number }) => `${d.file}:${d.line}`;

const differencesOf = (d: Detached) => (d.differences.length ? ` It differs from the variant: ${d.differences.map((x) => `${x.prop} ${x.found} instead of ${x.expected}`).join(', ')}.` : '');

const USES: Record<Reference['kind'], (reference: Reference, d: Detached) => string> = {
  component: (reference, d) => `Replace the <${d.tag}> at ${placeOf(d)} with <${reference.name}${d.variant ? ` variant="${d.variant}"` : ''}>${reference.importFrom ? ` (import ${reference.name} from '${reference.importFrom}')` : ''}.`,
  class: (reference, d) => `Give the <${d.tag}> at ${placeOf(d)} class="${reference.name}${d.variant ? ` ${d.variant}` : ''}" and drop its own button styles.`
};

export const buttonPrompt = (reference: Reference, d: Detached): string =>
  `${USES[reference.kind](reference, d)}${differencesOf(d)} Keep the label "${d.label}" and the handlers, props and attributes that are not styling. Do not change anything else.`;

const MAX_PLACES = 8;

export const textStylePrompt = (repeated: Repeated): string =>
  `The text style ${repeated.label} (size / weight / line height / letter spacing) is written by hand in ${repeated.count} places: ${repeated.places.slice(0, MAX_PLACES).map(placeOf).join(', ')}. Create one text style for it with the project's own pattern (theme token or class), then use it in every one of those places. Do not change anything else.`;
