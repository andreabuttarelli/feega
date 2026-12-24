import { acceptable } from './retitle';

export const TITLE_CLOSING = 'When you finish this turn, end your last message with one line exactly like <!-- feega-title: Two to five words | One short changelog line --> in the language the person writes in.';

const OPEN = '<!-- feega-title:';
const CLOSE = '-->';
const MARKER = /^<!--\s*feega-title:\s*(.+?)\s*\|\s*(.+?)\s*-->$/s;

export type TurnWords = { title: string; line: string };

export type Turn = { from: number; to: number; words: TurnWords };

type Open = { from: number; held: string; markers: string[] };

const wordsOf = (marker: string): TurnWords | null => {
  const found = marker.match(MARKER);
  const words = found && { title: found[1].trim(), line: found[2].trim() };

  return words && acceptable(words) ? words : null;
};

const partialStart = (text: string): number => {
  for (let size = Math.min(text.length, OPEN.length - 1); size > 0; size--) {
    if (OPEN.startsWith(text.slice(-size))) {
      return text.length - size;
    }
  }

  return -1;
};

export function titleFromTurn(said: string): TurnWords | null {
  const found = said.match(/<!--\s*feega-title:[\s\S]*?-->/);

  return found ? wordsOf(found[0]) : null;
}

export function turnTitles() {
  const open = new Map<string, Open>();
  const done: Turn[] = [];

  const stateOf = (chat: string, now: number): Open => open.get(chat) ?? { from: now, held: '', markers: [] };

  return {
    feed(chat: string, text: string, now: number): string {
      const state = stateOf(chat, now);
      open.set(chat, state);
      let pending = state.held + text;
      let shown = '';
      for (;;) {
        const start = pending.indexOf(OPEN);
        if (start === -1) {
          const cut = partialStart(pending);
          shown += cut === -1 ? pending : pending.slice(0, cut);
          state.held = cut === -1 ? '' : pending.slice(cut);
          return shown;
        }
        const end = pending.indexOf(CLOSE, start);
        if (end === -1) {
          shown += pending.slice(0, start);
          state.held = pending.slice(start);
          return shown;
        }
        shown += pending.slice(0, start);
        state.markers.push(pending.slice(start, end + CLOSE.length));
        pending = pending.slice(end + CLOSE.length).replace(/^\n/, '');
      }
    },
    end(chat: string, now: number): { turn: Turn | null; rest: string } {
      const state = open.get(chat);
      open.delete(chat);
      if (!state) {
        return { turn: null, rest: '' };
      }
      const words = state.markers.map(wordsOf).find((one) => one !== null) ?? null;
      const turn = words ? { from: state.from, to: now, words } : null;
      turn && done.push(turn);

      return { turn, rest: state.held };
    },
    of: (at: number): TurnWords | null => done.find((turn) => at >= turn.from && at <= turn.to)?.words ?? null
  };
}
