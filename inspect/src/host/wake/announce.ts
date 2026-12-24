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

const quoted = (text: string): string => text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

const WINDOWS_TOAST = (alert: Alert): string =>
  `Add-Type -AssemblyName System.Windows.Forms; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true; $n.ShowBalloonTip(10000, '${alert.title.replace(/'/g, "''")}', '${alert.body.replace(/'/g, "''")}', 'Info'); Start-Sleep -Seconds 11; $n.Dispose()`;

const openCommand = (os: Os, alert: Alert): string[] => {
  const [command, args] = openStep(os, alert.link);

  return [command, ...args];
};

export const commandOf: Record<Os, Record<Delivery, (alert: Alert) => string[]>> = {
  [Os.Mac]: {
    [Delivery.Notify]: (alert) => ['osascript', '-e', `display notification "${quoted(alert.body)}" with title "${quoted(alert.title)}"`],
    [Delivery.Open]: (alert) => openCommand(Os.Mac, alert)
  },
  [Os.Linux]: {
    [Delivery.Notify]: (alert) => ['notify-send', alert.title, alert.body],
    [Delivery.Open]: (alert) => openCommand(Os.Linux, alert)
  },
  [Os.Windows]: {
    [Delivery.Notify]: (alert) => ['powershell', '-NoProfile', '-Command', WINDOWS_TOAST(alert)],
    [Delivery.Open]: (alert) => openCommand(Os.Windows, alert)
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
  const [command, ...args] = commandOf[os][delivery](alertOf(root, proposal));
  await markNotified(root, [proposal.id]);
  await exec(command, args);
}
