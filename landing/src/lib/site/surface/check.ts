import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import { FLOAT_SIZE_RANGE, type Floater } from './float';
import { DOCS_PREFIX, type Meta, type Question, type Sourced } from './surface';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;
const BANNED_PUNCTUATION = /;|\s[-–—]\s|—/;

export const expectSourced = (items: readonly Sourced[]): void => {
  for (const { source, needle } of items) {
    const path = `${ROOT}${source}`;
    expect(existsSync(path), source).toBe(true);
    expect(readFileSync(path, 'utf8'), `${needle} in ${source}`).toContain(needle);
  }
};

export const expectDocsPage = (slug: string): void => {
  expect(existsSync(`${ROOT}${DOCS_PREFIX}${slug.replace(/\/$/, '')}.md`), slug).toBe(true);
};

export const expectMeta = ({ title, description }: Meta): void => {
  expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
  expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
};

export const expectBrandVoice = (copy: unknown): void => {
  expect(JSON.stringify(copy)).not.toMatch(BANNED_PUNCTUATION);
};

const PERCENT_MAX = 100;

export const expectFloaters = (items: readonly Floater[]): void => {
  for (const item of items) {
    expect(item.x, item.name).toBeGreaterThan(0);
    expect(item.x, item.name).toBeLessThan(PERCENT_MAX);
    expect(item.y, item.name).toBeGreaterThan(0);
    expect(item.y, item.name).toBeLessThan(PERCENT_MAX);
    expect(item.size, item.name).toBeGreaterThanOrEqual(FLOAT_SIZE_RANGE.min);
    expect(item.size, item.name).toBeLessThanOrEqual(FLOAT_SIZE_RANGE.max);
    expect(item.depth, item.name).toBeGreaterThanOrEqual(0);
    expect(item.depth, item.name).toBeLessThanOrEqual(1);
  }
  expect(new Set(items.map((item) => item.name)).size).toBe(items.length);
};

export const expectQuestions = (items: readonly Question[]): void => {
  expect(items.length).toBeGreaterThan(0);
  for (const item of items) {
    expect(item.q.endsWith('?')).toBe(true);
  }
};
