import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Os, type Exec } from '../../../inspect/src/host/wake/scheduler';

export type ServiceJob = { command: string[]; env: Record<string, string> };

export type ServiceDeps = { os: Os; home: string; uid: number; exec: Exec };

type Definition = { path: string; content: string; register: string[][]; unregister: string[][] };

const LABEL = 'app.feega.host';
const UNIT = 'feega-host.service';
const KEPT_ENV = ['PATH', 'FEEGA_TELEMETRY', 'DO_NOT_TRACK', 'FEEGA_WEB_URL', 'FEEGA_RELAY_URL'];
const RESTART_AFTER_S = 5;

type HostOptions = { roots: string[]; name?: string; relay?: string; web?: string };

export function serviceOf({ roots, name, relay, web }: HostOptions, env: NodeJS.ProcessEnv): ServiceJob {
  const flags = [...roots.flatMap((root) => ['--root', root]), ...(name ? ['--name', name] : []), ...(relay ? ['--relay', relay] : []), ...(web ? ['--web', web] : [])];

  return {
    command: ['npx', 'feega', 'host', ...flags],
    env: Object.fromEntries(KEPT_ENV.flatMap((key) => (env[key] === undefined ? [] : [[key, env[key]]])))
  };
}

const xml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const quoted = (text: string): string => `"${text.replace(/"/g, '\\"')}"`;

function mac(job: ServiceJob, { home, uid }: ServiceDeps): Definition {
  const path = join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`);
  const domain = `gui/${uid}`;
  const args = ['/usr/bin/env', ...job.command].map((a) => `    <string>${xml(a)}</string>`).join('\n');
  const env = Object.entries(job.env).map(([k, v]) => `    <key>${xml(k)}</key>\n    <string>${xml(v)}</string>`).join('\n');
  const content = `<?xml version="1.0" encoding="UTF-8"?>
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
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>${RESTART_AFTER_S}</integer>
</dict>
</plist>
`;

  return { path, content, register: [['launchctl', 'bootout', `${domain}/${LABEL}`], ['launchctl', 'bootstrap', domain, path]], unregister: [['launchctl', 'bootout', `${domain}/${LABEL}`]] };
}

function linux(job: ServiceJob, { home }: ServiceDeps): Definition {
  const path = join(home, '.config', 'systemd', 'user', UNIT);
  const env = Object.entries(job.env).map(([k, v]) => `Environment=${quoted(`${k}=${v}`)}`).join('\n');
  const content = `[Unit]\nDescription=Feega host\nAfter=network-online.target\n\n[Service]\n${env}\nExecStart=${job.command.map(quoted).join(' ')}\nRestart=always\nRestartSec=${RESTART_AFTER_S}\n\n[Install]\nWantedBy=default.target\n`;

  return { path, content, register: [['systemctl', '--user', 'daemon-reload'], ['systemctl', '--user', 'enable', '--now', UNIT]], unregister: [['systemctl', '--user', 'disable', '--now', UNIT]] };
}

const DEFINITIONS: Partial<Record<Os, (job: ServiceJob, deps: ServiceDeps) => Definition>> = { [Os.Mac]: mac, [Os.Linux]: linux };

function definitionOf(job: ServiceJob, deps: ServiceDeps): Definition {
  const make = DEFINITIONS[deps.os];
  if (!make) {
    throw new Error('feega host install supports macOS and Linux. Run npx feega host in a terminal that stays open on this computer.');
  }

  return make(job, deps);
}

async function attempt(exec: Exec, [command, ...args]: string[], strict: boolean): Promise<void> {
  try {
    await exec(command, args);
  } catch (error) {
    if (strict) {
      throw error;
    }
  }
}

export async function installService(deps: ServiceDeps, job: ServiceJob): Promise<void> {
  const def = definitionOf(job, deps);

  await mkdir(dirname(def.path), { recursive: true });
  await writeFile(def.path, def.content);
  for (const [index, step] of def.register.entries()) {
    await attempt(deps.exec, step, index === def.register.length - 1);
  }
}

export async function uninstallService(deps: ServiceDeps, job: ServiceJob): Promise<void> {
  const def = definitionOf(job, deps);

  for (const step of def.unregister) {
    await attempt(deps.exec, step, false);
  }
  await rm(def.path, { force: true });
  if (deps.os === Os.Linux) {
    await attempt(deps.exec, ['systemctl', '--user', 'daemon-reload'], false);
  }
}
