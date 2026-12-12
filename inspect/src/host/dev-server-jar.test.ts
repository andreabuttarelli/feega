import { cpSync, existsSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startDev, stopSpawned, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/', import.meta.url));
const REPO_MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url));
const STARTUP_MS = 90_000;

const LAUNCHER = fileURLToPath(new URL('../../dist/launcher', import.meta.url));

const hooks = () => ({ log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install: InstallPolicy.Skip, signal: new AbortController().signal }) satisfies StartHooks;

afterEach(() => stopSpawned());

describe.skipIf(!existsSync(LAUNCHER))('a SvelteKit app started the way the extension starts it', () => {
  it('carries a cookie jar, so the browser sign-in has somewhere to put the cookies', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-jar-'));
    cpSync(join(FIXTURES, 'sveltekit-css'), root, { recursive: true });
    writeFileSync(join(root, 'svelte.config.js'), 'export default {};');
    symlinkSync(REPO_MODULES, join(root, 'node_modules'));

    const running = await startDev(root, LAUNCHER, hooks());

    expect('jar' in running ? running.jar : undefined).toBeDefined();
  }, STARTUP_MS);
});
