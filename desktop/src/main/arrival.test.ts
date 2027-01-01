import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { keepStoredAt } from '../../../inspect/src/host/node-platform';
import { Stored } from '../../../inspect/src/host/platform';
import { EMPTY_WORK } from '../../../inspect/src/webview/home/work-memory';
import { arrivalOf } from './arrival';

const ROOT = '/work/bakery';
const NOW = 1_700_000_000_000;

const ask = () => ({ dir: ROOT, root: ROOT, lines: [], agent: 'gemini', env: { XDG_CACHE_HOME: mkdtempSync(join(tmpdir(), 'feega-arrival-')) }, now: NOW, stage: null });

it('brings the home talk into the project, and finds it again later', async () => {
  const wanted = ask();
  const first = await arrivalOf({ ...wanted, lines: [{ from: 'you', text: 'open bakery' }, { from: 'feego', text: 'here it is.' }] });
  await keepStoredAt(ROOT, wanted.env, Stored.Work, { ...EMPTY_WORK, chat: first.first!.chat, draft: 'half a sen', scroll: 40 });

  const again = await arrivalOf(wanted);

  expect(first.first).toMatchObject({ agent: 'gemini', items: [{ text: 'open bakery' }, { text: 'here it is.' }] });
  expect(again.first).toEqual({ ...first.first, draft: 'half a sen', scroll: 40 });
});

it('starts empty in a project never opened', async () => {
  expect((await arrivalOf(ask())).first).toEqual({ chat: null, items: [], draft: '', agent: null, scroll: null });
});

it('brings each project its own floating chat and open windows', async () => {
  const env = { XDG_CACHE_HOME: mkdtempSync(join(tmpdir(), 'feega-arrival-')) };
  const first = { ...ask(), env, dir: '/work/first', root: '/work/first' };
  const second = { ...ask(), env, dir: '/work/second', root: '/work/second' };
  const float = { x: 30, y: 40, w: 400, h: 500, shrunk: false };
  const wins = { list: [{ slug: 'a', state: 'floating', back: 'floating', rect: { x: 100, y: 80, w: 400, h: 500 }, dockWidth: 420, chat: 'c1' }], order: ['a'], width: 420, preview: true };
  await keepStoredAt(first.root, env, Stored.Work, { ...EMPTY_WORK, float, wins });
  await keepStoredAt(second.root, env, Stored.Work, { ...EMPTY_WORK, chat: 'other' });

  const one = await arrivalOf(first);
  const two = await arrivalOf(second);

  expect(one.work).toMatchObject({ float, wins });
  expect(two.work).toMatchObject({ chat: 'other' });
});
