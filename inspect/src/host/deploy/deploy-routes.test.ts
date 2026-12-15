import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deployRoutes } from './deploy-routes';
import { deployScriptOf } from './deploy-script';

const empty = new URLSearchParams();

describe('the deploy routes an agent reaches through MCP', () => {
  it('reads no script, saves one, then reads it back with the setup to follow', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-deploy-routes-'));
    const routes = deployRoutes(() => root);

    const before = (await routes['/deploy/script'](empty, null)) as Record<string, unknown>;
    const saved = await routes['/deploy/set'](empty, { script: 'npm run build && npx vercel --prod\n' });

    expect(before.script).toBeNull();
    expect(before.guide).toContain('.feega/deploy.sh');
    expect(saved).toEqual({ saved: '.feega/deploy.sh' });
    expect(deployScriptOf(root)).toBe('npm run build && npx vercel --prod\n');
  });

  it('refuses an empty script', async () => {
    const routes = deployRoutes(() => mkdtempSync(join(tmpdir(), 'feega-deploy-routes-')));

    expect(await routes['/deploy/set'](empty, { script: '  ' })).toEqual({ error: 'Send the script as text.' });
  });
});
