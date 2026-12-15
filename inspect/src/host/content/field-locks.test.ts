import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Hold } from '../../messages';
import { LOCKS_FILE, heldOf, holdField } from './field-locks';

describe('the fields a developer locks', () => {
  it('none until one is locked, then saved in the project and released again', () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-locks-'));

    expect(heldOf(root)).toEqual([]);
    holdField(root, 'src/Hero.svelte:4:3', Hold.Held);
    holdField(root, 'src/Hero.svelte:4:3', Hold.Held);
    expect(heldOf(root)).toEqual(['src/Hero.svelte:4:3']);
    expect(JSON.parse(readFileSync(join(root, LOCKS_FILE), 'utf8'))).toEqual({ held: ['src/Hero.svelte:4:3'] });

    holdField(root, 'src/Hero.svelte:4:3', Hold.Open);
    expect(heldOf(root)).toEqual([]);
  });
});
