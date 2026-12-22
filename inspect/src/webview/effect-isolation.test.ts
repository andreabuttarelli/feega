import { svelte } from '@sveltejs/vite-plugin-svelte';
import { JSDOM, VirtualConsole } from 'jsdom';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { effectIsolation } from '../../effect-isolation.mjs';

const ENTRY = 'virtual:entry';
const FIXTURE = fileURLToPath(new URL('./test-fixtures/Failing.svelte', import.meta.url));
const BUILD_MS = 60_000;

let script = '';

const entry = {
  name: 'entry',
  resolveId: (id: string) => (id === ENTRY ? id : null),
  load: (id: string) => (id === ENTRY ? `import { mount } from 'svelte'; import Failing from ${JSON.stringify(FIXTURE)}; window.start = (where) => mount(Failing, { target: document.body, props: { where } });` : null)
};

beforeAll(async () => {
  const out = (await build({ configFile: false, logLevel: 'silent', plugins: [entry, effectIsolation(), svelte({ configFile: false })], build: { write: false, minify: false, rollupOptions: { input: ENTRY, output: { format: 'iife' } } } })) as Rollup.RollupOutput;
  script = out.output[0].code;
}, BUILD_MS);

async function broken(where: string) {
  const errors: string[] = [];
  const console = new VirtualConsole();
  console.on('jsdomError', (error) => errors.push(error.message));
  const { window } = new JSDOM('<body></body>', { runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: console });
  window.eval(script);
  (window as unknown as { start: (where: string) => void }).start(where);
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
  const click = async (id: string) => (window.document.getElementById(id)?.click(), await settled());
  const text = (id: string) => window.document.getElementById(id)?.textContent;
  await click('click');
  await click('break');
  await click('click');
  await click('click');

  return { click, text, errors };
}

describe('a computed value that keeps failing', () => {
  it.each(['bare', 'effect', 'boundary'])('leaves the rest of the screen alive when read in: %s', async (where) => {
    const { text } = await broken(where);

    expect(text('rest')).toBe('3/3');
  });

  it('is told, so it reaches the log', async () => {
    expect((await broken('bare')).errors.join()).toContain('no value after');
  });

  it('shows the way back of its own area, which then works again', async () => {
    const { click, text } = await broken('boundary');
    expect(text('repair')).toBe('Reload this part');

    await click('repair');
    await click('click');

    expect(text('area')).toBe('value 4');
  });
});
