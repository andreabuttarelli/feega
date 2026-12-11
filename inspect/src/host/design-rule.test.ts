import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Check, auditedPaths, findingsOf } from '../audit';
import { appendDesignRule, ruleLineOf } from './design-rule';
import type { CloudComment } from './cloud-api';

const comment = (body: string): CloudComment => ({ id: 'c1', sessionId: 's1', authorId: 'u1', authorName: 'Ada', body, selector: 'h1.title', sourceFile: 'src/routes/+page.svelte', sourceLine: 12, sourceCol: 3, parentId: null, createdAt: '2026-12-11T10:00:00Z', resolvedAt: null, resolvedBy: null });

const rootOf = () => mkdtempSync(join(tmpdir(), 'feega-rule-'));

describe('ruleLineOf', () => {
  it('makes one line with the place', () => {
    expect(ruleLineOf(comment('Titles\n  stay   short'))).toBe('- Titles stay short (src/routes/+page.svelte:12)');
  });
});

describe('appendDesignRule', () => {
  it('creates DESIGN.md with a heading when missing', async () => {
    const root = rootOf();
    await appendDesignRule(root, '- Titles stay short');
    expect(readFileSync(join(root, 'DESIGN.md'), 'utf8')).toBe('# Design rules\n\n- Titles stay short\n');
  });

  it('appends under existing content, keeping it', async () => {
    const root = rootOf();
    writeFileSync(join(root, 'DESIGN.md'), '# Brand\n\nOrange.');
    await appendDesignRule(root, '- Titles stay short');
    expect(readFileSync(join(root, 'DESIGN.md'), 'utf8')).toBe('# Brand\n\nOrange.\n- Titles stay short\n');
  });

  it('does not repeat a rule', async () => {
    const root = rootOf();
    await appendDesignRule(root, '- Titles stay short');
    await appendDesignRule(root, '- Titles stay short');
    expect(readFileSync(join(root, 'DESIGN.md'), 'utf8').match(/Titles/g)).toHaveLength(1);
  });

  it('makes the DESIGN.md audit check pass', async () => {
    const root = rootOf();
    const missing = () => findingsOf({ seo: null, h1: null, paths: auditedPaths(readdirSync(root)) }).some((f) => f.check === Check.DesignMd);
    expect(missing()).toBe(true);
    await appendDesignRule(root, '- Titles stay short');
    expect(missing()).toBe(false);
  });
});
