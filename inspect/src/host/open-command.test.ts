import { describe, expect, it } from 'vitest';
import { isWebUrl, openStep } from './open-command';

const HOSTILE = 'http://127.0.0.1:3000/?a=1&calc.exe&b=2';

describe('openStep', () => {
  it('never goes through a shell on Windows', () => {
    const [command, args] = openStep('win32', HOSTILE);

    expect(command).not.toMatch(/cmd/i);
    expect(args).not.toContain('/c');
    expect(args).not.toContain('start');
  });

  it('hands the Windows target over as one argument', () => {
    const [command, args] = openStep('win32', HOSTILE);

    expect(command).toBe('rundll32');
    expect(args).toEqual(['url.dll,FileProtocolHandler', HOSTILE]);
  });

  it('keeps open on macOS and xdg-open elsewhere', () => {
    expect(openStep('darwin', HOSTILE)).toEqual(['open', [HOSTILE]]);
    expect(openStep('linux', HOSTILE)).toEqual(['xdg-open', [HOSTILE]]);
  });
});

describe('isWebUrl', () => {
  it('accepts http and https', () => {
    expect(isWebUrl('http://localhost:3000/')).toBe(true);
    expect(isWebUrl('https://oh.feega.app/cli/callback?x=1')).toBe(true);
  });

  it.each(['file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'calc.exe', '-a Calculator', 'ms-msdt:/id', ''])('rejects %s', (url) => {
    expect(isWebUrl(url)).toBe(false);
  });
});
