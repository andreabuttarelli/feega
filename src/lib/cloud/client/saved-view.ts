import { NOT_CONNECTED, NO_WRITE, type SavedSummary } from '../saved-summary';

export enum BarAction {
  Connect = 'connect',
  Allow = 'allow',
  Retry = 'retry',
  Download = 'download'
}

export type SavedView = ({ kind: 'saved'; text: string; href: string | null } | { kind: 'bar'; text: string; button: { label: string; action: BarAction } | null; extra: { label: string; action: BarAction } | null }) & { notes?: string[] };

const FAILURES_BEFORE_BAR = 3;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

type Bar = { text: (summary: SavedSummary) => string; label: string; action: BarAction };

const timeOf = (ms: number): string => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

const BARS: { when: (summary: SavedSummary) => boolean; bar: Bar }[] = [
  { when: (summary) => summary.error === NOT_CONNECTED, bar: { text: () => "GitHub isn't connected. Your work isn't saved outside this machine.", label: 'Connect GitHub', action: BarAction.Connect } },
  { when: (summary) => summary.error === NO_WRITE, bar: { text: () => "Feega can't write to this repository.", label: 'Allow access', action: BarAction.Allow } },
  { when: (summary) => summary.failures >= FAILURES_BEFORE_BAR, bar: { text: (summary) => (summary.savedAtMs ? `Not saved since ${timeOf(summary.savedAtMs)}.` : 'Not saved yet.'), label: 'Try again', action: BarAction.Retry } }
];

const agoOf = (nowMs: number, savedAtMs: number): string => {
  const minutes = Math.floor((nowMs - savedAtMs) / MINUTE_MS);

  return minutes < 1 ? 'just now' : `${minutes} min ago`;
};

const copySentence = (summary: SavedSummary, nowMs: number): string => {
  if (!summary.hasCopy) {
    return '';
  }
  if (!summary.copyUntilMs || summary.copyUntilMs <= nowMs) {
    return ' A private copy is still kept.';
  }

  const days = Math.ceil((summary.copyUntilMs - nowMs) / DAY_MS);

  return ` A private copy is kept for ${days} day${days === 1 ? '' : 's'}.`;
};

export function savedViewOf(summary: SavedSummary | null, ask: { nowMs: number; member: boolean }): SavedView | null {
  const view = lineOf(summary, ask);
  const notes = summary?.notes ?? [];

  return view && notes.length > 0 ? { ...view, notes } : view;
}

function lineOf(summary: SavedSummary | null, { nowMs, member }: { nowMs: number; member: boolean }): SavedView | null {
  if (!summary) {
    return null;
  }

  const found = BARS.find((entry) => entry.when(summary))?.bar;
  if (found) {
    return { kind: 'bar', text: `${found.text(summary)}${copySentence(summary, nowMs)}`, button: member ? { label: found.label, action: found.action } : null, extra: member && summary.hasCopy ? { label: 'Download the copy', action: BarAction.Download } : null };
  }

  return summary.savedAtMs ? { kind: 'saved', text: `Saved to GitHub, ${agoOf(nowMs, summary.savedAtMs)}`, href: summary.linkUrl } : null;
}
