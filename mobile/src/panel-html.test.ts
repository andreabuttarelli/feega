import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../app.json';

const { assertPanel } = require('../scripts/panel.cjs');

const dir = mkdtempSync(path.join(tmpdir(), 'feega-panel-'));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the chat panel shipped in the app', () => {
  it('stops the build loudly when it is missing', () => {
    expect(() => assertPanel(path.join(dir, 'panel.html'))).toThrow('npm run panel');
  });

  it('lets the build go on when it is there', () => {
    writeFileSync(path.join(dir, 'panel.html'), '<!doctype html>');

    expect(() => assertPanel(path.join(dir, 'panel.html'))).not.toThrow();
  });

  it('is made by expo prebuild', () => {
    expect(app.expo.plugins).toContain('./plugins/panel-html');
  });
});
