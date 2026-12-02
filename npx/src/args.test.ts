import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LinkMode } from '../../inspect/src/host/review-link';
import { Browser, Run, SignInMode, argsOf, usageOf } from './args';

describe('npx feega arguments', () => {
  it('no argument opens the current folder on a free port in the browser', () => {
    expect(argsOf([], resolve('/work'))).toEqual({ run: Run.Editor, dir: resolve('/work'), port: 0, browser: Browser.Open });
  });

  it('a folder, a port and --no-open', () => {
    expect(argsOf(['landing', '--port', '4100', '--no-open'], resolve('/work'))).toEqual({ run: Run.Editor, dir: resolve('/work', 'landing'), port: 4100, browser: Browser.Stay });
  });

  it('--port=N and an absolute folder', () => {
    expect(argsOf(['--port=4100', '/abs/app'], resolve('/work'))).toMatchObject({ dir: resolve('/abs/app'), port: 4100 });
  });

  it('--url takes the address of a running dev server, as a folder may follow', () => {
    expect(argsOf(['--url', 'localhost:5173', 'web'], resolve('/work'))).toEqual({ run: Run.Editor, dir: resolve('/work', 'web'), port: 0, browser: Browser.Open, url: 'http://localhost:5173' });
    expect(argsOf(['--url=http://127.0.0.1:3000/x'], resolve('/work'))).toMatchObject({ url: 'http://127.0.0.1:3000' });
  });

  it('--url needs a web address', () => {
    expect(argsOf(['--url', 'nope nope'], '/w')).toEqual({ run: Run.Error, reason: 'the --url must be a web address like http://localhost:5173' });
    expect(argsOf(['--url'], '/w')).toMatchObject({ run: Run.Error });
  });

  it('--help and --version', () => {
    expect(argsOf(['--help'], '/w').run).toBe(Run.Help);
    expect(argsOf(['-h'], '/w').run).toBe(Run.Help);
    expect(argsOf(['--version'], '/w').run).toBe(Run.Version);
  });

  it('an unknown flag or a bad port is an error', () => {
    expect(argsOf(['--nope'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --nope' });
    expect(argsOf(['--port', 'x'], '/w')).toEqual({ run: Run.Error, reason: 'the port must be a number' });
  });

  it('the mcp command is always available and named in the help', () => {
    expect(argsOf(['mcp'], '/w')).toEqual({ run: Run.Mcp });
    expect(usageOf()).toMatch(/npx feega mcp/);
  });

  it('a folder named mcp is still a folder after a flag', () => {
    expect(argsOf(['--no-open', 'mcp'], resolve('/w'))).toMatchObject({ run: Run.Editor, dir: resolve('/w', 'mcp') });
  });

  it('connect takes the code of a Feega Cloud session', () => {
    expect(argsOf(['connect', 'abc.def'], resolve('/w'))).toEqual({ run: Run.Connect, code: 'abc.def', dir: resolve('/w') });
    expect(argsOf(['connect'], '/w')).toEqual({ run: Run.Error, reason: 'connect needs the code shown by Feega Cloud' });
    expect(usageOf()).toMatch(/npx feega connect <code>/);
  });

  it('review-link prints the branch link, or the live room with --live', () => {
    expect(argsOf(['review-link'], resolve('/w'))).toEqual({ run: Run.ReviewLink, mode: LinkMode.Branch, dir: resolve('/w') });
    expect(argsOf(['review-link', '--live'], resolve('/w'))).toEqual({ run: Run.ReviewLink, mode: LinkMode.Live, dir: resolve('/w') });
    expect(argsOf(['review-link', '--x'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --x' });
    expect(usageOf()).toMatch(/npx feega review-link \[--live\]/);
  });

  it('sign-in signs this computer in to Feega and is named in the help', () => {
    expect(argsOf(['sign-in'], '/w')).toEqual({ run: Run.SignIn, mode: SignInMode.Browser });
    expect(argsOf(['sign-in', '--device'], '/w')).toEqual({ run: Run.SignIn, mode: SignInMode.Device });
    expect(argsOf(['sign-in', '--x'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --x' });
    expect(usageOf()).toMatch(/npx feega sign-in/);
  });

  it('the help names commands as feega once the global command is known', () => {
    expect(usageOf('feega')).toMatch(/Usage: feega connect <code>/);
    expect(usageOf('feega')).not.toMatch(/npx feega/);
  });
});
