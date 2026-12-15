import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEPLOY_FILE, deployScriptOf, runDeploy, saveDeploy } from './deploy-script';

const project = () => mkdtempSync(join(tmpdir(), 'feega-deploy-'));

describe('the deploy script of a project', () => {
  it('is missing until an agent writes one', () => {
    expect(deployScriptOf(project())).toBeNull();
  });

  it('is saved executable in the project, where the next Publish finds it', () => {
    const root = project();

    saveDeploy(root, 'echo hi\n');

    expect(deployScriptOf(root)).toBe('echo hi\n');
    expect(statSync(join(root, DEPLOY_FILE)).mode & 0o100).toBeTruthy();
  });

  it('runs in the project folder, streams its lines and returns the last address it printed', async () => {
    const root = project();
    saveDeploy(root, 'pwd\necho "Preview: https://a.example.app"\necho "Live at https://site.example.com/"\n');
    const lines: string[] = [];

    const out = await runDeploy(root, (line) => lines.push(line));

    expect(out).toEqual({ ok: true, url: 'https://site.example.com/' });
    expect(lines.some((line) => line.endsWith(root.split('/').pop()!))).toBe(true);
  });

  it('reports a failed deploy with no address', async () => {
    const root = project();
    saveDeploy(root, 'echo "https://x.example.com"\nexit 3\n');

    expect(await runDeploy(root, () => undefined)).toEqual({ ok: false, url: null });
  });
});
