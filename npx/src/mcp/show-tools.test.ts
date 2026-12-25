import { expect, it } from 'vitest';
import { showTools } from './show-tools';

it('lets the agent try again when an element is not found, and never repeats an offered move', () => {
  const { description } = showTools(async () => ({ ok: true })).feega_show;

  expect(description).toContain('take the selector from the source');
  expect(description).toContain('not-possible, read the source again and try once more');
  expect(description).toContain('Never repeat an offered move');
});
