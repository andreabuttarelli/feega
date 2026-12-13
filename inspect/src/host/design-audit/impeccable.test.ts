import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AuditScope, AuditState, DesignSeverity } from './design-audit';
import { impeccableAudit, type Exec } from './impeccable';

const DETECT = readFileSync(new URL('./fixtures/detect.json', import.meta.url), 'utf8');
const ROOT = '/work/site';

const answering = (stdout: string, stderr = ''): Exec => async () => ({ stdout, stderr });

describe('impeccableAudit', () => {
  it('turns the detect output into findings with root-relative files', async () => {
    const result = await impeccableAudit(ROOT, answering(DETECT)).run(AuditScope.Source);
    expect(result.state).toBe(AuditState.Ready);
    expect(result.findings[0]).toMatchObject({ rule: 'gradient-text', file: 'src/routes/pricing/+page.svelte', line: 4, severity: DesignSeverity.Warning, category: 'slop' });
  });

  it('keeps the selector of a browser finding and no file', async () => {
    const result = await impeccableAudit(ROOT, answering(DETECT)).run(AuditScope.Browser, 'http://localhost:5173/');
    expect(result.findings[1]).toMatchObject({ file: null, selector: 'p.sub', line: 0 });
  });

  it('scans only the changed files in source mode', async () => {
    const seen: string[][] = [];
    await impeccableAudit(ROOT, async (args) => (seen.push(args), { stdout: '[]', stderr: '' })).run(AuditScope.Source);
    expect(seen[0]).toEqual(['detect', '--json', '--changed']);
  });

  it('asks for the page url, with a phone viewport when told to', async () => {
    const seen: string[][] = [];
    await impeccableAudit(ROOT, async (args) => (seen.push(args), { stdout: '[]', stderr: '' }), true).run(AuditScope.Browser, 'http://localhost:5173/');
    expect(seen[0]).toEqual(['detect', '--json', '--viewport', '390x844', 'http://localhost:5173/']);
  });

  it('reports a missing CLI without installing anything', async () => {
    const result = await impeccableAudit(ROOT, answering('', 'npm error could not determine executable to run')).run(AuditScope.Source);
    expect(result).toEqual({ state: AuditState.Missing, findings: [] });
  });

  it('reports other failures as failed', async () => {
    expect((await impeccableAudit(ROOT, answering('', 'Error: --changed reads the changed files from git')).run(AuditScope.Source)).state).toBe(AuditState.Failed);
  });
});
