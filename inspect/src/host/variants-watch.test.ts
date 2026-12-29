import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { watchUnder } from './variants-watch';
import { isSavedPicture } from '../../../packages/boards/src/saved-picture';

const WAIT_MS = 600;

const rest = () => new Promise((done) => setTimeout(done, WAIT_MS));

describe('watching the boards folder', () => {
  it('stays quiet while pictures are saved', async () => {
    const root = mkdtempSync(join(tmpdir(), 'watch-'));
    mkdirSync(join(root, '.feega/boards/home/pictures'), { recursive: true });
    await rest();
    const changed = vi.fn();
    const watching = watchUnder('.feega/boards', isSavedPicture)(root, changed);
    writeFileSync(join(root, '.feega/boards/home/pictures/card.0123456789ab.webp'), 'x');
    await rest();
    expect(changed).not.toHaveBeenCalled();

    writeFileSync(join(root, '.feega/boards/home/board.json'), '{}');
    await rest();
    watching.dispose();
    expect(changed).toHaveBeenCalled();
  });
});
