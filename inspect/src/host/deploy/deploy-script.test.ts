import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DeployTarget } from '../../messages';
import { DEPLOY_FILE, runDeploy } from './deploy-script';

const made: string[] = [];

function project(script: string) {
  const root = mkdtempSync(join(tmpdir(), 'feega-deploy-'));
  made.push(root);
  mkdirSync(join(root, '.feega'));
  writeFileSync(join(root, DEPLOY_FILE[DeployTarget.Production]), script);

  return root;
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('runDeploy', () => {
  it('runs the project deploy script and reads the printed address', async () => {
    const root = project('#!/bin/sh\necho building\necho https://example.test/live\n');

    await expect(runDeploy(root, DeployTarget.Production)).resolves.toEqual({
      ok: true,
      url: 'https://example.test/live',
      log: ['building', 'https://example.test/live']
    });
  });

  it('returns the script output when the deploy exits non-zero', async () => {
    const root = project('#!/bin/sh\necho boom >&2\nexit 2\n');
    const result = await runDeploy(root, DeployTarget.Production);

    expect(result.ok).toBe(false);
    expect(result.url).toBeNull();
    expect(result.log).toContain('boom');
  });
});
