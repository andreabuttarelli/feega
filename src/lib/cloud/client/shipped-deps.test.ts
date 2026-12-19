import { test } from 'vitest';
import assert from 'node:assert/strict';
import { shippedDeps } from './shipped-deps';

const answering = (status: number, bytes = [1, 2, 3]) => async () => new Response(status === 200 ? new Uint8Array(bytes) : null, { status });

test('a published snapshot is returned as bytes', async () => {
  const lookup = shippedDeps('https://deps.test', answering(200));

  assert.deepEqual([...((await lookup('abc')) as Uint8Array)], [1, 2, 3]);
});

test('the snapshot is looked up by its key under the base url', async () => {
  const asked: string[] = [];
  const lookup = shippedDeps('https://deps.test/', async (url) => (asked.push(String(url)), new Response(null, { status: 404 })));

  await lookup('abc');
  assert.deepEqual(asked, ['https://deps.test/abc.bin']);
});

test('no snapshot published means a plain install', async () => {
  assert.equal(await shippedDeps('https://deps.test', answering(404))('abc'), null);
});

test('an unreachable host means a plain install', async () => {
  const lookup = shippedDeps('https://deps.test', async () => {
    throw new TypeError('offline');
  });

  assert.equal(await lookup('abc'), null);
});

test('no base url means no lookup', async () => {
  const asked: string[] = [];
  const lookup = shippedDeps('', async (url) => (asked.push(String(url)), new Response(null, { status: 200 })));

  assert.equal(await lookup('abc'), null);
  assert.deepEqual(asked, []);
});
