import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { openStep } from '../open-command';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { SIGNALS_DIR } from '../signals/signal-store';
import { proposalLink } from './proposal-link';
import { Os, type Exec } from './scheduler';

export enum Delivery {
  Notify = 'notify',
  Open = 'open'
}

export type Alert = { title: string; body: string; link: string };

export const NOTIFIED_FILE = join(SIGNALS_DIR, 'notified.json');

const TITLE = 'Feega';

export type Step = { argv: string[]; env?: Record<string, string> };

const TOAST_TITLE_VAR = 'FEEGA_TOAST_TITLE';
const TOAST_BODY_VAR = 'FEEGA_TOAST_BODY';

const MAC_NOTIFY_SCRIPT = ['on run argv', 'display notification (item 1 of argv) with title (item 2 of argv)', 'end run'];

const WINDOWS_TOAST = `Add-Type -AssemblyName System.Windows.Forms; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true; $n.ShowBalloonTip(10000, $env:${TOAST_TITLE_VAR}, $env:${TOAST_BODY_VAR}, 'Info'); Start-Sleep -Seconds 11; $n.Dispose()`;

const openStepOf = (os: Os, alert: Alert): Step => {
  const [command, args] = openStep(os, alert.link);

  return { argv: [command, ...args] };
};

export const commandOf: Record<Os, Record<Delivery, (alert: Alert) => Step>> = {
  [Os.Mac]: {
    [Delivery.Notify]: (alert) => ({ argv: ['osascript', ...MAC_NOTIFY_SCRIPT.flatMap((line) => ['-e', line]), alert.body, alert.title] }),
    [Delivery.Open]: (alert) => openStepOf(Os.Mac, alert)
  },
  [Os.Linux]: {
    [Delivery.Notify]: (alert) => ({ argv: ['notify-send', alert.title, alert.body] }),
    [Delivery.Open]: (alert) => openStepOf(Os.Linux, alert)
  },
  [Os.Windows]: {
    [Delivery.Notify]: (alert) => ({ argv: ['powershell', '-NoProfile', '-Command', WINDOWS_TOAST], env: { [TOAST_TITLE_VAR]: alert.title, [TOAST_BODY_VAR]: alert.body } }),
    [Delivery.Open]: (alert) => openStepOf(Os.Windows, alert)
  }
};

export const toAnnounce = (proposals: Proposal[], notified: string[]): Proposal[] => proposals.filter((p) => p.state === ProposalState.Ready && !notified.includes(p.id));

export async function loadNotified(root: string): Promise<string[]> {
  try {
    const raw = JSON.parse(await readFile(join(root, NOTIFIED_FILE), 'utf8')) as unknown;

    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export async function markNotified(root: string, ids: string[]): Promise<void> {
  const all = [...new Set([...(await loadNotified(root)), ...ids])];
  await mkdir(dirname(join(root, NOTIFIED_FILE)), { recursive: true });
  await writeFile(join(root, NOTIFIED_FILE), JSON.stringify(all));
}

export const alertOf = (root: string, proposal: Proposal): Alert => ({ title: TITLE, body: `${proposal.agent}: ${proposal.line}`, link: proposalLink(root, proposal.id) });

export async function announce({ os, root, exec }: { os: Os; root: string; exec: Exec }, proposal: Proposal, delivery: Delivery): Promise<void> {
  if (!toAnnounce([proposal], await loadNotified(root)).length) {
    return;
  }
  const { argv: [command, ...args], env } = commandOf[os][delivery](alertOf(root, proposal));
  await markNotified(root, [proposal.id]);
  await exec(command, args, env);
}
