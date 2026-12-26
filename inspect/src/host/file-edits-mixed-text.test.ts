import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { fileEdits } from './file-edits';

const TITLE = `<script lang="ts">
  let mounted = $state(false);
</script>

<span class="line">design in your codebase.</span>
<span class="line quiet">watch it <span class="avatar">{#if mounted}<Face label="Feega" />{/if}</span> get better.</span>
`;

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-mixed-text-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { vite: '^5.0.0', svelte: '^5.0.0' } }));
  writeFileSync(join(root, 'src/Title.svelte'), TITLE);
  return root;
}

describe('editing a line that holds an inline component', () => {
  it('writes the words and keeps the component in the file', async () => {
    const root = project();

    const out = await fileEdits(root).edit({ at: 'src/Title.svelte:6:1', prop: LiveProp.Text, value: 'look at it get better.', was: 'watch it  get better.' });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/Title.svelte'), 'utf8')).toBe(TITLE.replace('watch it ', 'look at it '));
  });

  it('says why and leaves the file alone when the words on both sides change', async () => {
    const root = project();

    const out = await fileEdits(root).edit({ at: 'src/Title.svelte:6:1', prop: LiveProp.Text, value: 'look at it get worse.', was: 'watch it  get better.' });

    expect(out).toEqual({ ok: false, reason: 'src/Title.svelte:6: the text does not match the source, or the change spans several parts' });
    expect(readFileSync(join(root, 'src/Title.svelte'), 'utf8')).toBe(TITLE);
  });
});
