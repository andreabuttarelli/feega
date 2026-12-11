import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CloudComment } from './cloud-api';

export const DESIGN_FILE = 'DESIGN.md';

const NEW_FILE = '# Design rules\n\n';
const WHITESPACE = /\s+/g;

export const ruleLineOf = (comment: CloudComment): string => `- ${comment.body.replace(WHITESPACE, ' ').trim()} (${comment.sourceFile}:${comment.sourceLine})`;

export async function appendDesignRule(root: string, line: string): Promise<void> {
  const file = join(root, DESIGN_FILE);
  const current = await readFile(file, 'utf8').catch(() => null);

  if (current === null) {
    await writeFile(file, `${NEW_FILE}${line}\n`);
    return;
  }
  if (current.split('\n').includes(line)) {
    return;
  }

  const gap = current === '' || current.endsWith('\n') ? '' : '\n';
  await appendFile(file, `${gap}${line}\n`);
}
