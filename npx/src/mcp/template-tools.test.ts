import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';
import type { Catalog } from '../../../packages/library/src/catalog';
import { templateTools } from './template-tools';

const catalog = async () => ({ items: [], tokens: [] }) as unknown as Catalog;
const ASK = { template: Template.Blank, stack: Stack.ReactVite };

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'template-'));
});

describe('starting an app from a template', () => {
  it('writes it in the open folder beside what is there', async () => {
    writeFileSync(join(dir, 'photo.png'), 'mine');
    await templateTools(dir, catalog).feega_template_start.run(ASK as never);

    expect(existsSync(join(dir, 'package.json'))).toBe(true);
    expect(readFileSync(join(dir, 'photo.png'), 'utf8')).toBe('mine');
  });

  it('writes nothing over a file of the person', async () => {
    writeFileSync(join(dir, 'index.html'), 'mine');

    await expect(templateTools(dir, catalog).feega_template_start.run(ASK as never)).rejects.toThrow('index.html');
    expect(readFileSync(join(dir, 'index.html'), 'utf8')).toBe('mine');
    expect(existsSync(join(dir, 'package.json'))).toBe(false);
  });

  it('is not offered in a folder with an app', () => {
    writeFileSync(join(dir, 'package.json'), '{}');

    expect(templateTools(dir, catalog)).toEqual({});
  });
});
