import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const manifest = (name: string, deps: Record<string, string>) => JSON.stringify({ name, scripts: { dev: 'x' }, dependencies: deps });

const WEB = manifest('web', { next: '15' });
const DOCS = manifest('docs', { astro: '5' });
const GIT_MARK = '.git/HEAD';

export const MONOREPO_FILES = {
  'package.json': '{"private":true}',
  [GIT_MARK]: 'ref: refs/heads/main',
  'apps/web/package.json': WEB,
  'apps/docs/package.json': DOCS
};

export const SIBLING_FILES = {
  [`app.example/${GIT_MARK}`]: 'ref: refs/heads/main',
  'app.example/package.json': WEB,
  [`landing/${GIT_MARK}`]: 'ref: refs/heads/main',
  'landing/package.json': DOCS
};

export function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-workspace-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}
