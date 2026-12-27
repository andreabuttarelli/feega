import { expect, it } from 'vitest';
import { z } from 'zod';
import { showTools } from './show-tools';

it('lets the agent try again when an element is not found, and never repeats an offered move', () => {
  const { description } = showTools(async () => ({ ok: true })).feega_show;

  expect(description).toContain('take the selector from the source');
  expect(description).toContain('not-possible, read the source again and try once more');
  expect(description).toContain('Never repeat an offered move');
});

it('shows the shape of a call, for agents that see the description before the schema', () => {
  const { description, input } = showTools(async () => ({ ok: true })).feega_show;
  const example = JSON.parse(description.match(/Example: (\{.*\})\./)?.[1] ?? '{}');

  expect(z.object(input).safeParse(example).success).toBe(true);
});

it('takes one frame of a board to open', () => {
  const { input } = showTools(async () => ({ ok: true })).feega_show;

  expect(z.object(input).safeParse({ steps: [{ action: 'open', kind: 'board', target: 'posters', frame: 'launch' }] }).success).toBe(true);
});
