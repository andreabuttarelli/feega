import { expect, it, vi } from 'vitest';
import { PreviewState } from '../../messages';
import { previews, type Started } from './previews';

const DIR = '/copy';

it('stops a preview that was released while it was starting', async () => {
  let started: (value: Started) => void = () => undefined;
  const stop = vi.fn();
  const shown = previews({
    start: () => new Promise((done) => (started = done)),
    ports: { take: async () => 1, release: () => undefined } as never,
    post: () => undefined
  });

  void shown.ensure(DIR);
  await vi.waitFor(() => expect(shown.list()[0]?.port).toBe(1));
  const released = shown.release(DIR);
  started({ url: 'http://127.0.0.1:1', stop });
  await released;

  expect(stop).toHaveBeenCalledOnce();
  expect(shown.list().filter((each) => each.state === PreviewState.Ready)).toEqual([]);
});
