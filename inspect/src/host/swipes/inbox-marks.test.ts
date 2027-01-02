import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { InboxMark } from '../../messages';
import { inboxMarks } from './inbox-marks';

it('keeps every mark when two devices mark at the same moment', async () => {
  const root = await mkdtemp(join(tmpdir(), 'marks-'));
  const marks = inboxMarks(() => root);

  await Promise.all([marks.set(['note:a'], InboxMark.Seen), marks.set(['note:b'], InboxMark.Later), marks.set(['note:c'], InboxMark.Later)]);
  await marks.set(['note:b'], InboxMark.Now);

  expect(await inboxMarks(() => root).load()).toEqual({ seen: ['note:a'], later: ['note:c'] });
  expect(await readFile(join(root, '.feega/inbox/.gitignore'), 'utf8')).toBe('*\n');
});
