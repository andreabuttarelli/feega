import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export enum Os {
  Mac = 'darwin',
  Linux = 'linux',
  Windows = 'win32'
}

export type Job = { dir: string; command: string[]; env: Record<string, string> };

export type Where = { home: string; uid: number };

export type Exec = (command: string, args: string[], env?: Record<string, string>) => Promise<void>;

export type Deps = Where & { os: Os; exec: Exec };

type Definition = { files: { path: string; content: string }[]; register: string[][]; unregister: string[][] };

const LABEL = 'app.feega.wake';
const UNIT = 'feega-wake';
const TASK = 'FeegaWake';
const INTERVAL_MINUTES = 30;
const KEPT_ENV = ['PATH', 'FEEGA_TELEMETRY', 'DO_NOT_TRACK'];
const WATCHED = ['.git', 'logs', 'HEAD'];

const MAC_DISCLOSURE = 'macOS will show "Feega" under System Settings > General > Login Items & Extensions > Background Items. Turn it off there at any time, or run the same command with --uninstall.';

export const disclosureOf = (os: Os): string | null => (os === Os.Mac ? MAC_DISCLOSURE : null);

export const jobOf = ({ dir, env }: { dir: string; env: NodeJS.ProcessEnv }): Job => ({
  dir,
  command: ['npx', 'feega', 'wake', dir],
  env: Object.fromEntries(KEPT_ENV.flatMap((key) => (env[key] === undefined ? [] : [[key, env[key]]])))
});

const xml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const quoted = (text: string): string => `"${text.replace(/"/g, '\\"')}"`;

const plistOf = (job: Job): string => {
  const args = ['/usr/bin/env', ...job.command].map((a) => `    <string>${xml(a)}</string>`).join('\n');
  const env = Object.entries(job.env).map(([k, v]) => `    <key>${xml(k)}</key>\n    <string>${xml(v)}</string>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
${env}
  </dict>
  <key>StartCalendarInterval</key>
  <array>
    <dict>
      <key>Minute</key>
      <integer>0</integer>
    </dict>
    <dict>
      <key>Minute</key>
      <integer>${INTERVAL_MINUTES}</integer>
    </dict>
  </array>
  <key>WatchPaths</key>
  <array>
    <string>${xml(join(job.dir, ...WATCHED))}</string>
  </array>
  <key>RunAtLoad</key>
  <false/>
</dict>
</plist>
`;
};

const mac = (job: Job, { home, uid }: Where): Definition => {
  const path = join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`);
  const domain = `gui/${uid}`;

  return {
    files: [{ path, content: plistOf(job) }],
    register: [['launchctl', 'bootout', `${domain}/${LABEL}`], ['launchctl', 'bootstrap', domain, path]],
    unregister: [['launchctl', 'bootout', `${domain}/${LABEL}`]]
  };
};

const linux = (job: Job, { home }: Where): Definition => {
  const dir = join(home, '.config', 'systemd', 'user');
  const env = Object.entries(job.env).map(([k, v]) => `Environment=${quoted(`${k}=${v}`)}`).join('\n');
  const service = `[Unit]\nDescription=Feega wakeup\n\n[Service]\nType=oneshot\n${env}\nExecStart=${job.command.map(quoted).join(' ')}\n`;
  const timer = `[Unit]\nDescription=Feega wakeup timer\n\n[Timer]\nOnCalendar=*:0/${INTERVAL_MINUTES}\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`;

  return {
    files: [{ path: join(dir, `${UNIT}.service`), content: service }, { path: join(dir, `${UNIT}.timer`), content: timer }],
    register: [['systemctl', '--user', 'daemon-reload'], ['systemctl', '--user', 'enable', '--now', `${UNIT}.timer`]],
    unregister: [['systemctl', '--user', 'disable', '--now', `${UNIT}.timer`]]
  };
};

const windows = (job: Job): Definition => ({
  files: [],
  register: [['schtasks', '/Create', '/F', '/SC', 'MINUTE', '/MO', String(INTERVAL_MINUTES), '/TN', TASK, '/TR', job.command.map(quoted).join(' ')]],
  unregister: [['schtasks', '/Delete', '/F', '/TN', TASK]]
});

export const definitionOf: Record<Os, (job: Job, where: Where) => Definition> = {
  [Os.Mac]: mac,
  [Os.Linux]: linux,
  [Os.Windows]: windows
};

const attempt = async (exec: Exec, [command, ...args]: string[], strict: boolean): Promise<void> => {
  try {
    await exec(command, args);
  } catch (error) {
    if (strict) {
      throw error;
    }
  }
};

export async function install({ os, exec, ...where }: Deps, job: Job): Promise<void> {
  const def = definitionOf[os](job, where);

  for (const file of def.files) {
    await mkdir(dirname(file.path), { recursive: true });
    await writeFile(file.path, file.content);
  }
  for (const [index, step] of def.register.entries()) {
    await attempt(exec, step, index === def.register.length - 1);
  }
}

export async function uninstall({ os, exec, ...where }: Deps, job: Job): Promise<void> {
  const def = definitionOf[os](job, where);

  for (const step of def.unregister) {
    await attempt(exec, step, false);
  }
  for (const file of def.files) {
    await rm(file.path, { force: true });
  }
  if (os === Os.Linux) {
    await attempt(exec, ['systemctl', '--user', 'daemon-reload'], false);
  }
}
