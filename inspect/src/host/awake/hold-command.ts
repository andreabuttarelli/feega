export type HoldCommand = { file: string; args: string[] };

const ES_CONTINUOUS_SYSTEM_REQUIRED = '0x80000001';
const WINDOWS_POLL_SECONDS = 5;

const windowsScript = (pid: number): string =>
  [
    "Add-Type -Namespace Feega -Name Power -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint flags);'",
    `[Feega.Power]::SetThreadExecutionState(${ES_CONTINUOUS_SYSTEM_REQUIRED}) | Out-Null`,
    `while (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds ${WINDOWS_POLL_SECONDS} }`
  ].join('; ');

const BUILDERS: Record<string, (pid: number) => HoldCommand> = {
  darwin: (pid) => ({ file: 'caffeinate', args: ['-i', '-w', String(pid)] }),
  linux: (pid) => ({ file: 'systemd-inhibit', args: ['--what=sleep', '--who=Feega', '--why=An agent is working', '--mode=block', 'tail', `--pid=${pid}`, '-f', '/dev/null'] }),
  win32: (pid) => ({ file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', windowsScript(pid)] })
};

export const holdCommand = (platform: string, pid: number): HoldCommand | null => BUILDERS[platform]?.(pid) ?? null;
