import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeployTarget } from '../../messages';
import { deployRoutes } from './deploy-routes';
import { deployScriptOf } from './deploy-script';

const empty = new URLSearchParams();

describe('the deploy routes an agent reaches through MCP', () => {
  it('reads no script, saves one for staging, then reads it back', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-deploy-routes-'));
    const routes = deployRoutes(() => root);

    const before = (await routes['/deploy/script'](new URLSearchParams({ target: 'staging' }), null)) as Record<string, unknown>;
    const saved = await routes['/deploy/set'](empty, { script: 'npx vercel\n', target: 'staging' });

    expect(before).toMatchObject({ target: DeployTarget.Staging, script: null, file: '.feega/deploy-staging.sh' });
    expect(saved).toEqual({ saved: '.feega/deploy-staging.sh' });
    expect(deployScriptOf(root, DeployTarget.Staging)).toBe('npx vercel\n');
  });

  it('saves for production when no target is given, and refuses an empty script', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-deploy-routes-'));
    const routes = deployRoutes(() => root);

    expect(await routes['/deploy/set'](empty, { script: 'echo' })).toEqual({ saved: '.feega/deploy.sh' });
    expect(await routes['/deploy/set'](empty, { script: '  ' })).toEqual({ error: 'Send the script as text.' });
  });
});
