import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bindable, fileOrigins, originPorts } from './preview-origin';

const FIRST = 41_400;
const COUNT = 20;
const SLOW_CLOSE_PROBES = 20;

describe('a preview restarted in the same session', () => {
  it('waits for its own previous server to let go of the port', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'origins-')), 'ports.json');
    let probes = 0;
    const slowToClose = async (port: number) => (probes++ < SLOW_CLOSE_PROBES ? false : bindable(port));
    const book = originPorts({ book: fileOrigins(path), free: slowToClose, log: () => undefined, first: FIRST, count: COUNT, wait: async () => undefined });
    probes = SLOW_CLOSE_PROBES;
    const first = await book.portFor('/work/shop');
    probes = 0;

    expect(await book.portFor('/work/shop')).toBe(first);
  });
});
