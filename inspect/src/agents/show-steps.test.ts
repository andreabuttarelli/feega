import { expect, it } from 'vitest';
import { requestOf, ShowSource } from './show-steps';

it('keeps the chat that is asking', () => {
  const who = { source: ShowSource.Outside, askedAgoMs: null };

  expect(requestOf(new URLSearchParams({ steps: '[]', chat: 'c1' }), 'r', who).chat).toBe('c1');
  expect(requestOf(new URLSearchParams({ steps: '[]' }), 'r', who).chat).toBeUndefined();
});
