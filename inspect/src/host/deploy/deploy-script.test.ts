import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeployTarget } from '../../messages';
import { DEPLOY_FILE, deployScriptOf, runDeploy, saveDeploy } from './deploy-script';

const project = () => mkdtempSync(join(tmpdir(), 'feega-deploy-'));

describe('the deploy scripts of a project', () => {
  it('are missing until an agent writes one', () => {
    expect(deployScriptOf(project(), DeployTarget.Production)).toBeNull();
  });

  it('are saved executable, one per target', () => {
    const root = project();

    saveDeploy(root, DeployTarget.Staging, 'echo staging\n');

    expect(deployScriptOf(root, DeployTarget.Staging)).toBe('echo staging\n');
    expect(deployScriptOf(root, DeployTarget.Production)).toBeNull();
    expect(statSync(join(root, DEPLOY_FILE[DeployTarget.Staging])).mode & 0o100).toBeTruthy();
  });

  it('run in the project folder and return the last address printed', async () => {
    const root = project();
    saveDeploy(root, DeployTarget.Production, 'echo "Preview: https://a.example.app"\necho "Live at https://site.example.com/"\n');

    expect(await runDeploy(root, DeployTarget.Production)).toMatchObject({ ok: true, url: 'https://site.example.com/' });
  });

  it('report a failed deploy with its lines and no address', async () => {
    const root = project();
    saveDeploy(root, DeployTarget.Production, 'echo "https://x.example.com"\nexit 3\n');

    expect(await runDeploy(root, DeployTarget.Production)).toEqual({ ok: false, url: null, log: ['https://x.example.com'] });
  });
});
