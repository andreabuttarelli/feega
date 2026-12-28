import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { spotOf } from './change-spot';

const PAGE = '<main>\n  <p>One</p>\n  <button\n    class="two">Deux</button>\n</main>\n';

describe('see it', () => {
  it('finds the element an absolute-path diff changed, whole file or snippet', async () => {
    const root = await mkdtemp(join(tmpdir(), 'spot-'));
    const path = join(root, 'index.html');
    await writeFile(path, PAGE);

    expect(await spotOf(root, { path, before: PAGE.replace('Deux', 'Two'), after: PAGE })).toEqual({ file: 'index.html', line: 3 });
    expect(await spotOf(root, { path, before: 'class="two">Two<', after: 'class="two">Deux<' })).toEqual({ file: 'index.html', line: 3 });
    expect(await spotOf(root, { path: join(tmpdir(), 'elsewhere.html'), before: '', after: '' })).toBeNull();
  });
});
