import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Consent, FIRST_TIME_SENTENCE, Repo, fileConsent } from './consent';

const dirs: string[] = [];

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const gitDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-consent-'));
  dirs.push(dir);

  return dir;
};

describe('the switch of a project for carrying its work', () => {
  it('is unasked until the person answers', () => {
    expect(fileConsent(gitDir()).read()).toBe(Consent.Unasked);
  });

  it('remembers the answer for this project on this computer', () => {
    const dir = gitDir();

    fileConsent(dir).write(Consent.On);
    expect(fileConsent(dir).read()).toBe(Consent.On);

    fileConsent(dir).write(Consent.Off);
    expect(fileConsent(dir).read()).toBe(Consent.Off);
  });

  it('is unasked again when the file is damaged or says something unknown', () => {
    const dir = gitDir();

    writeFileSync(join(dir, 'feega-carry-consent.json'), '{"consent":"maybe"}');
    expect(fileConsent(dir).read()).toBe(Consent.Unasked);

    writeFileSync(join(dir, 'feega-carry-consent.json'), 'not json');
    expect(fileConsent(dir).read()).toBe(Consent.Unasked);
  });

  it('says in plain words where a copy of a public repository sits', () => {
    expect(FIRST_TIME_SENTENCE[Repo.Public]).toContain('not published on GitHub');
    expect(FIRST_TIME_SENTENCE[Repo.Private]).toContain('your own GitHub repository');
  });
});
