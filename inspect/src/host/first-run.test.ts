import { describe, expect, it } from 'vitest';
import { StartCause } from './dev-server';
import { NO_APP_MESSAGE, Recovery, commandFor, friendlyReason, recoveryOf, scriptOfCommand } from './first-run';

describe('what the user is told when the first run cannot start', () => {
  it('no package.json says where to run Feega', () => {
    expect(friendlyReason(StartCause.NoPackage, 'whatever')).toBe(NO_APP_MESSAGE);
    expect(NO_APP_MESSAGE).toBe("No app found here. Run Feega in your app's folder (the one with package.json and a dev script).");
  });

  it('no dev script says so', () => {
    expect(friendlyReason(StartCause.NoScript, 'x has no dev script')).toContain('No dev script');
  });

  it('a cause without a friendly text keeps the raw reason', () => {
    expect(friendlyReason(StartCause.Timeout, 'did not answer')).toBe('did not answer');
  });
});

describe('how a refusal can be recovered', () => {
  it.each([
    [StartCause.NoScript, Recovery.PickScript],
    [StartCause.NoPackage, Recovery.PickApp],
    [StartCause.MissingModule, Recovery.Install],
    [StartCause.MissingDeps, Recovery.Install],
    [StartCause.Syntax, Recovery.None],
    [undefined, Recovery.None]
  ])('%s recovers by %s', (cause, recovery) => {
    expect(recoveryOf(cause)).toBe(recovery);
  });
});

describe('a picked script', () => {
  it('becomes the command the setting remembers', () => {
    expect(commandFor(['pnpm', 'run'], 'serve:local')).toBe('pnpm run serve:local');
  });

  it('is read back from the remembered command', () => {
    expect(scriptOfCommand('npm run serve:local', ['build', 'serve:local'])).toBe('serve:local');
  });

  it('is not read from a command that runs something else', () => {
    expect(scriptOfCommand('node server.js', ['build', 'serve:local'])).toBeNull();
    expect(scriptOfCommand('', ['build'])).toBeNull();
  });
});
