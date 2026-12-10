import { describe, expect, it } from 'vitest';
import { Access, guardedPath } from './file-path';

const ACCEPTED = ['src/App.svelte', 'a.txt', './src/a.ts', 'src//a.ts', 'src\\a.ts', 'src/.gitignore', 'package.json.md'];

describe('guardedPath', () => {
  it.each(ACCEPTED)('accepts %s for both accesses', (path) => {
    expect(guardedPath(path, Access.Read)).toMatchObject({ ok: true });
    expect(guardedPath(path, Access.Write)).toMatchObject({ ok: true });
  });

  it('normalises to a clean relative path', () => {
    expect(guardedPath('./src//a.ts', Access.Write)).toEqual({ ok: true, path: 'src/a.ts' });
    expect(guardedPath('src\\a.ts', Access.Write)).toEqual({ ok: true, path: 'src/a.ts' });
  });

  it.each(['', '   ', '/etc/passwd', 'C:\\x', '../x', 'src/../../x', 'src/..', 'a\0b', 'src/../.npmrc'])('refuses outside the project: %j', (path) => {
    expect(guardedPath(path, Access.Read)).toMatchObject({ ok: false });
  });

  it('refuses a non string', () => {
    expect(guardedPath(undefined, Access.Read)).toMatchObject({ ok: false });
  });

  it.each(['.env', '.env.local', 'app/.env.production', '.envrc', '.envrc.md', '.dev.vars', '.git/config', 'sub/.git/hooks/x', 'app/.git', '.aws/credentials', '.ssh/config', 'cert.pem', 'keys/id_rsa', 'keys/id_rsa.pub', '.npmrc', 'apps/web/.npmrc'])('refuses to read and to write %s', (path) => {
    expect(guardedPath(path, Access.Read)).toMatchObject({ ok: false });
    expect(guardedPath(path, Access.Write)).toMatchObject({ ok: false });
  });

  it.each(['package.json', 'apps/web/package.json', '.vscode/tasks.json', '.vscode/settings.json', '.husky/pre-commit', '.github/workflows/ci.yml', '.gitlab-ci.yml', '.circleci/config.yml', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'Cargo.lock'])('writes %s never, reads it freely', (path) => {
    expect(guardedPath(path, Access.Write)).toMatchObject({ ok: false });
    expect(guardedPath(path, Access.Read)).toMatchObject({ ok: true });
  });

  it.each(['.ENV', '.Env.Local', '.GitHub/workflows/x.yml', 'Package.JSON', 'KEYS/ID_RSA', 'CERT.PEM'])('matches %s whatever the case', (path) => {
    expect(guardedPath(path, Access.Write)).toMatchObject({ ok: false });
  });

  it.each(['.env::$DATA', 'C:foo', 'a:b', '.env.', '.env ', 'src/a./b', 'src/a /b', 'src/file.', '.github./workflows/x.yml'])('refuses the Windows alias %j', (path) => {
    expect(guardedPath(path, Access.Write)).toMatchObject({ ok: false });
    expect(guardedPath(path, Access.Read)).toMatchObject({ ok: false });
  });

  it('says which access was refused', () => {
    expect(guardedPath('package.json', Access.Write)).toEqual({ ok: false, reason: 'Feega does not write package.json.' });
  });
});
