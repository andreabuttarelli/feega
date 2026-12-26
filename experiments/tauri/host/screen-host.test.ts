import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { settingsStore } from '../../../desktop/src/main/store';
import { screenHost } from './screen-host';

describe('the home screen wiring', () => {
  it('asks nothing of the desk while it is being built', () => {
    const data = mkdtempSync(join(tmpdir(), 'feega-wire-'));
    const unbuilt = () => {
      throw new ReferenceError('the desk is not built yet');
    };

    expect(() => screenHost({ data, host: join(data, 'feega-host'), store: settingsStore(data), desk: unbuilt, send: () => undefined })).not.toThrow();
    rmSync(data, { recursive: true, force: true });
  });
});
