import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from './locales/en.json';

const SOURCE_ROOT = 'src';
const LOCALES_DIR = join('src', 'lib', 'i18n', 'locales');
const QUOTED_KEY = /(['"`])([A-Za-z][\w-]*(?:\.[\w-]+)*\.?)(?=\1|\$\{)/g;
const TEMPLATE_PREFIX = /`([A-Za-z][\w-]*(?:\.[\w-]+)*\.)\$\{/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return path === LOCALES_DIR ? [] : sourceFiles(path);
    }
    return /\.(svelte|ts|js)$/.test(entry.name) ? [path] : [];
  });
}

function referencedStrings(): Set<string> {
  const found = new Set<string>();
  for (const file of sourceFiles(SOURCE_ROOT)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(QUOTED_KEY)) {
      found.add(match[2].replace(/\.$/, ''));
    }
    for (const match of text.matchAll(TEMPLATE_PREFIX)) {
      found.add(match[1].replace(/\.$/, ''));
    }
  }
  return found;
}

function leafKeys(tree: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object' ? leafKeys(value as Record<string, unknown>, path) : [path];
  });
}

function isReferenced(key: string, referenced: Set<string>): boolean {
  const segments = key.split('.');
  for (let length = segments.length; length >= 2; length--) {
    if (referenced.has(segments.slice(0, length).join('.'))) {
      return true;
    }
  }
  return false;
}

function hasKey(tree: Record<string, unknown>, key: string): boolean {
  let node: unknown = tree;
  for (const segment of key.split('.')) {
    if (!node || typeof node !== 'object' || !(segment in node)) {
      return false;
    }
    node = (node as Record<string, unknown>)[segment];
  }
  return true;
}

const TRANSLATE_CALL = /\$_\(\s*(['"])([A-Za-z][\w-]*(?:\.[\w-]+)+)\1/g;

function translatedKeys(): string[] {
  return sourceFiles(SOURCE_ROOT).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(TRANSLATE_CALL)].map((match) => match[2])
  );
}

describe('en.json has every key the code translates', () => {
  it('no $_() call renders its raw key to the user', () => {
    const missing = [...new Set(translatedKeys())].filter((key) => !hasKey(en, key));
    expect(missing).toEqual([]);
  });
});

describe('en.json ships only strings the app can show', () => {
  it('has no key that no code names, literally or as a namespace prefix: every page downloads the whole file before hydrating', () => {
    const referenced = referencedStrings();
    const unreferenced = leafKeys(en).filter((key) => !isReferenced(key, referenced));
    expect(unreferenced).toEqual([]);
  });
});
