import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETTINGS, SettingKey } from './settings';

const MANIFEST = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf8')).contributes.configuration.properties;
const FLAGS = [SettingKey.FigmaComponents, SettingKey.Penpot];

describe('the design import flags', () => {
  it.each(FLAGS)('%s is off by default in the settings and in the manifest', (key) => {
    expect(SETTINGS.find((row) => row.key === key)?.fallback).toBe(false);
    expect(MANIFEST[key].default).toBe(false);
  });
});
