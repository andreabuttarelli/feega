import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type TestAccount = { email: string; password: string };

const ENV_EXAMPLE = '.env.example';

const NAME_PAIRS = [
  ['TEST_USER_EMAIL', 'TEST_USER_PASSWORD'],
  ['TEST_EMAIL', 'TEST_PASSWORD'],
  ['E2E_EMAIL', 'E2E_PASSWORD'],
  ['E2E_USER_EMAIL', 'E2E_USER_PASSWORD'],
  ['DEMO_EMAIL', 'DEMO_PASSWORD'],
  ['DEMO_USERNAME', 'DEMO_PASSWORD'],
  ['SEED_USER_EMAIL', 'SEED_USER_PASSWORD']
];

const QUOTES = /^(["'])(.*)\1$/;

function valuesOf(text: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const line of text.split('\n')) {
    const at = line.indexOf('=');
    if (at < 1 || line.trimStart().startsWith('#')) {
      continue;
    }
    values.set(line.slice(0, at).trim(), line.slice(at + 1).trim().replace(QUOTES, '$2'));
  }

  return values;
}

export function testAccountOf(text: string): TestAccount | null {
  const values = valuesOf(text);
  for (const [email, password] of NAME_PAIRS) {
    if (values.get(email) && values.get(password)) {
      return { email: values.get(email)!, password: values.get(password)! };
    }
  }

  return null;
}

export async function projectTestAccount(root: string): Promise<TestAccount | null> {
  return testAccountOf(await readFile(join(root, ENV_EXAMPLE), 'utf8').catch(() => ''));
}
