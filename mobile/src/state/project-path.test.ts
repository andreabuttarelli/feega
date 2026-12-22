import { describe, expect, it } from 'vitest';
import { relativeTo } from './project-path';

const CWD = '/Users/ada/code/site';

describe('relativeTo', () => {
  it('shows a file of the project relative to it', () => {
    expect(relativeTo(CWD, `Write ${CWD}/src/a.ts`)).toBe('Write src/a.ts');
  });

  it('keeps the full path of a file outside the project', () => {
    expect(relativeTo(CWD, 'Write /etc/hosts')).toBe('Write /etc/hosts');
  });

  it('does not mistake a sibling folder for the project', () => {
    expect(relativeTo(CWD, `Write ${CWD}-old/a.ts`)).toBe(`Write ${CWD}-old/a.ts`);
  });

  it('does not cut a longer path that only ends like the project', () => {
    expect(relativeTo('/tmp/site', 'Write /other/tmp/site/a.ts')).toBe('Write /other/tmp/site/a.ts');
  });

  it('reads the macOS private alias of the project folder', () => {
    expect(relativeTo('/tmp/site', 'Write /private/tmp/site/a.ts')).toBe('Write a.ts');
  });

  it('leaves the text alone without a project folder', () => {
    expect(relativeTo('', 'Write /a/b')).toBe('Write /a/b');
  });
});
