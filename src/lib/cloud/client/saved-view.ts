import { NOT_CONNECTED, NO_WRITE, NO_WRITE_ASKED, type SavedSummary } from '../saved-summary';

export enum BarAction {
  Connect = 'connect',
  Allow = 'allow',
  Retry = 'retry',
  Download = 'download',
  Meant = 'meant'
}

export type SavedView = ({ kind: 'saved'; text: string; href: string | null; title: string | null } | { kind: 'bar'; text: string; button: { label: string; action: BarAction } | null; extra: { label: string; action: BarAction } | null }) & { notes?: string[] };

const FAILURES_BEFORE_BAR = 3;
const PRIVATE_TITLE = 'Saved with Feega. This repo is public, so it goes to GitHub only when you say so.';
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

enum Copy {
  Append = 'append',
  Own = 'own'
}

type Bar = { text: (summary: SavedSummary, nowMs: number) => string; label: string; action: BarAction; copy: Copy };

const timeOf = (ms: number): string => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

const daysOf = (untilMs: number, nowMs: number): string => {
  const days = Math.ceil((untilMs - nowMs) / DAY_MS);

  return `${days} day${days === 1 ? '' : 's'}`;
};

const safetyOf = (summary: SavedSummary, nowMs: number): string => {
  if (!summary.hasCopy) {
    return 'Your work is only in this cloud project.';
  }

  return summary.copyUntilMs && summary.copyUntilMs > nowMs ? `Your work is safe with us for ${daysOf(summary.copyUntilMs, nowMs)}.` : 'Your work is safe with us for now.';
};

const refused = (reason: string, label = 'Try again', action = BarAction.Retry): Bar => ({ text: (summary, nowMs) => `${reason} ${safetyOf(summary, nowMs)}`, label, action, copy: Copy.Own });

const CONNECT: Bar = { text: () => "GitHub isn't connected. Your work isn't saved outside this cloud project.", label: 'Connect GitHub', action: BarAction.Connect, copy: Copy.Append };

const FAILING: Bar = { text: (summary) => (summary.savedAtMs ? `Not saved since ${timeOf(summary.savedAtMs)}.` : 'Not saved yet.'), label: 'Try again', action: BarAction.Retry, copy: Copy.Append };

const WAITING: Bar = { text: (summary, nowMs) => `Waiting for ${summary.owner ?? 'the owner'} to approve Feega on GitHub. ${safetyOf(summary, nowMs)}`, label: 'Allow it on GitHub', action: BarAction.Allow, copy: Copy.Own };

const REFUSALS: Record<string, Bar> = {
  [NO_WRITE]: refused("GitHub won't let Feega save this project yet.", 'Allow it on GitHub', BarAction.Allow),
  protected: refused("GitHub's branch rules block Feega's branch. Allow branches named feega/*."),
  moved: refused('The saved branch changed on GitHub, so Feega did not overwrite it.'),
  'too-big': refused('Some files are too big to save to GitHub from here. Remove them or add them to .gitignore.'),
  'files-missing': { text: () => 'Most files are gone in this cloud project, so Feega kept your last save. Did you remove them yourself?', label: 'Yes, save it like this', action: BarAction.Meant, copy: Copy.Append },
  failed: refused('GitHub did not accept the save.')
};

function barOf(summary: SavedSummary): Bar | null {
  if (summary.error === NOT_CONNECTED) {
    return CONNECT;
  }

  if (summary.error === NO_WRITE_ASKED) {
    return WAITING;
  }

  const refusal = summary.error ? REFUSALS[summary.error.split(':')[0]] : undefined;
  if (refusal) {
    return refusal;
  }

  return summary.failures >= FAILURES_BEFORE_BAR ? FAILING : null;
}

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

  return ` A private copy is kept for ${daysOf(summary.copyUntilMs, nowMs)}.`;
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

  const bar = barOf(summary);
  if (bar) {
    const text = `${bar.text(summary, nowMs)}${bar.copy === Copy.Append ? copySentence(summary, nowMs) : ''}`;

    return { kind: 'bar', text, button: member ? { label: bar.label, action: bar.action } : null, extra: member && summary.hasCopy ? { label: 'Download the copy', action: BarAction.Download } : null };
  }

  if (!summary.savedAtMs) {
    return null;
  }
  if (summary.privateOnly) {
    return { kind: 'saved', text: `Saved with Feega, ${agoOf(nowMs, summary.savedAtMs)}`, href: null, title: PRIVATE_TITLE };
  }

  return { kind: 'saved', text: `Saved to GitHub, ${agoOf(nowMs, summary.savedAtMs)}`, href: summary.linkUrl, title: null };
}
