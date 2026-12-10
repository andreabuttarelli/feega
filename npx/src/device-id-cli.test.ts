import { describe, expect, it } from 'vitest';
import { Run, argsOf, usageOf } from './args';
import { printDeviceId } from './device-id-cli';

const ID = 'c0ffee00c0ffee00c0ffee00c0ffee00';

describe('npx feega device-id', () => {
  it('prints the id telemetry sends, alone on a line', () => {
    const said: string[] = [];

    expect(printDeviceId({ deviceId: () => ID, say: (line) => said.push(line) })).toBe(0);
    expect(said).toEqual([ID]);
  });

  it('is a command and a flag', () => {
    expect(argsOf(['device-id'], '/w')).toEqual({ run: Run.DeviceId });
    expect(argsOf(['--device-id'], '/w')).toEqual({ run: Run.DeviceId });
  });

  it('is named in the help', () => {
    expect(usageOf()).toMatch(/npx feega device-id/);
  });

  it('a folder named device-id after a flag is still a folder', () => {
    expect(argsOf(['--no-open', 'device-id'], '/w').run).toBe(Run.Editor);
  });
});
