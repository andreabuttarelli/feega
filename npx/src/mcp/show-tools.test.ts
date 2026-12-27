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

it('takes a view beside another, and refuses a size nobody could use', () => {
  const { input } = showTools(async () => ({ ok: true })).feega_show;
  const place = (share: number) => z.object(input).safeParse({ steps: [{ action: 'place', kind: 'flow', where: 'below', beside: 'tab1', share }] }).success;

  expect(place(40)).toBe(true);
  expect(place(2)).toBe(false);
});

it('changes the top bar through the same road, and says why something was refused', async () => {
  const asked: unknown[] = [];
  const answer = (outcome: string, note?: string) => async (query: string) => (asked.push(JSON.parse(new URLSearchParams(query).get('steps')!)), { ok: true, results: [{ outcome, note }], seeing: { bar: [{ id: 'docs' }] } });
  const item = { id: 'docs', label: 'docs', link: 'https://docs.feega.app' };

  expect(await showTools(answer('done')).feega_top_bar.run({ op: 'put', item })).toEqual({ outcome: 'done', bar: [{ id: 'docs' }] });
  expect(asked).toEqual([[{ action: 'bar', bar: { op: 'put', item } }]]);
  await expect(showTools(answer('not-possible', 'no icon x')).feega_top_bar.run({ op: 'put', item })).rejects.toThrow('no icon x');
});
