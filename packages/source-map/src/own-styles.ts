import { createRequire } from 'node:module';
import { join } from 'node:path';

const STYLES = /<style[\s>]/;
const OPTIONS = /<svelte:options\b([^>]*)>/;
const CSS_OPTION = /\bcss\s*=/;
const INJECTED = 'css="injected"';
const FIRST_WITH_OPTION = 5;

function svelteMajor(root: string): number {
  try {
    return Number.parseInt(createRequire(join(root, 'package.json'))('svelte/package.json').version, 10);
  } catch {
    return 0;
  }
}

export function withOwnStyles(code: string, file: string, root: string): string {
  if (!file.endsWith('.svelte') || !STYLES.test(code) || svelteMajor(root) < FIRST_WITH_OPTION) {
    return code;
  }
  const options = OPTIONS.exec(code);
  if (!options) {
    return `<svelte:options ${INJECTED} />${code}`;
  }

  return CSS_OPTION.test(options[1]) ? code : code.replace('<svelte:options', `<svelte:options ${INJECTED}`);
}
