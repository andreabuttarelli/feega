import type { RunInfo } from '../../../inspect/src/host/wake/run-status';

export enum Act {
  Open = 'open',
  Discard = 'discard',
  Pause = 'pause',
  PauseDay = 'pause-day',
  Resume = 'resume',
  Settings = 'settings',
  Quit = 'quit'
}

export type Ready = { id: string; agent: string; project: string; route: string; line: string; dir: string };

export type TrayInput = { running: RunInfo | null; ready: Ready[]; paused: boolean };

export type Item = { label?: string; act?: Act; id?: string; dir?: string; enabled?: boolean; items?: Item[] };

const SEPARATOR: Item = {};
const LABEL_MAX = 90;

const cut = (text: string): string => (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text);

const runningItems = (running: RunInfo | null): Item[] => (running ? [{ label: `${running.agent} is working`, enabled: false }, { label: running.line, enabled: false }, SEPARATOR] : []);

const readyItem = (proposal: Ready): Item => ({
  label: cut(`${proposal.agent} · ${proposal.project}: ${proposal.line}`),
  items: [
    { label: 'Open', act: Act.Open, id: proposal.id, dir: proposal.dir },
    { label: 'Discard', act: Act.Discard, id: proposal.id, dir: proposal.dir }
  ]
});

const readyItems = (ready: Ready[]): Item[] => (ready.length ? [...ready.map(readyItem), SEPARATOR] : []);

const pauseItems = (paused: boolean): Item[] =>
  paused
    ? [{ label: 'Resume wakeups', act: Act.Resume }]
    : [
        { label: 'Pause 1 hour', act: Act.Pause },
        { label: 'Pause until tomorrow', act: Act.PauseDay }
      ];

export const trayMenuOf = ({ running, ready, paused }: TrayInput): Item[] => [
  ...runningItems(running),
  ...readyItems(ready),
  ...pauseItems(paused),
  SEPARATOR,
  { label: 'Wake settings…', act: Act.Settings },
  { label: 'Quit Feega', act: Act.Quit }
];
