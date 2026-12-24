import { PassThrough } from 'node:stream';
import { expect, it } from 'vitest';
import { folderFrom, folderLine } from './folder-line';

const ASK = { dir: '/work/my "bakery"', path: '/opt/bin:/usr/bin' };

it('hears the folder in pieces and ignores other lines', async () => {
  const input = new PassThrough();
  const heard = folderFrom(input);
  const line = folderLine(ASK);

  input.write('noise\nfeega-folder {broken\n');
  input.write(line.slice(0, 20));
  input.write(line.slice(20));

  expect(await heard).toEqual(ASK);
});
