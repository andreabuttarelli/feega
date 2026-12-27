import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { diskTree } from '../../../inspect/src/host/disk-tree';
import { Launch, launchCandidates, launchPlan } from './first-launch';

it('opens the folder it was started with, also without an app, and never the working folder without one', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'launch-'));
  const given = launchCandidates({ argv: ['feega', empty], cwd: '/', packaged: true });

  expect(await launchPlan(given, '/', ['/'], diskTree)).toEqual({ step: Launch.Project, dir: empty });
  expect(await launchPlan([], empty, ['/'], diskTree)).toEqual({ step: Launch.Home });
});
