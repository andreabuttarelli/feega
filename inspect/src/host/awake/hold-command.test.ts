import { describe, expect, it } from 'vitest';
import { holdCommand } from './hold-command';

const PID = 4242;

describe('holdCommand', () => {
  it('macOS watches the process with caffeinate', () => {
    expect(holdCommand('darwin', PID)).toEqual({ file: 'caffeinate', args: ['-i', '-w', '4242'] });
  });

  it('Linux inhibits sleep for as long as the process lives', () => {
    const command = holdCommand('linux', PID)!;

    expect(command.file).toBe('systemd-inhibit');
    expect(command.args).toEqual(expect.arrayContaining(['--what=sleep', '--who=Feega', '--mode=block']));
    expect(command.args.slice(-4)).toEqual(['tail', '--pid=4242', '-f', '/dev/null']);
  });

  it('Windows sets the execution state and leaves when the process is gone', () => {
    const command = holdCommand('win32', PID)!;
    const script = command.args.at(-1)!;

    expect(command.file).toBe('powershell.exe');
    expect(command.args).toContain('-NoProfile');
    expect(script).toContain('SetThreadExecutionState');
    expect(script).toContain('0x80000001');
    expect(script).toContain('Get-Process -Id 4242');
  });

  it('has nothing for other platforms', () => {
    expect(holdCommand('freebsd', PID)).toBeNull();
  });
});
