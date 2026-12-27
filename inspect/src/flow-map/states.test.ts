import { describe, expect, it } from 'vitest';
import { firstText, serverStates } from './states';

describe('server states', () => {
  it('leaves out a form reply, which is not what the page shows', () => {
    const source = `export const actions = { analyze: async () => fail(400, { error: 'That does not look like a public web address.' }) };`;

    expect(serverStates('+page.server.ts', source)).toEqual([]);
  });
});

describe('first text', () => {
  it('never reads the script of a page as its text', () => {
    const source = `<script lang="ts">\n  import SiteNotFound from '$lib/site/SiteNotFound.svelte';\n</script>\n\n<SiteNotFound />`;

    expect(firstText(source)).toBeNull();
  });
});
