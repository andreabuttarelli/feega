import { acceptable } from './retitle';

export const TITLE_CLOSING = 'When you finish this turn, end your last message with one line exactly like <!-- feega-title: Two to five words | One short changelog line --> in the language the person writes in.';

const MARKER = /<!--\s*feega-title:\s*(.+?)\s*\|\s*(.+?)\s*-->/;

export type TurnWords = { title: string; line: string };

export function titleFromTurn(said: string): TurnWords | null {
  const found = said.match(MARKER);
  const words = found && { title: found[1].trim(), line: found[2].trim() };

  return words && acceptable(words) ? words : null;
}

export type Turn = { from: number; to: number; words: TurnWords };

export function turnTitles() {
  const heard = new Map<string, { from: number; text: string }>();
  const done: Turn[] = [];

  return {
    text(chat: string, text: string, now: number) {
      const open = heard.get(chat) ?? { from: now, text: '' };
      heard.set(chat, { from: open.from, text: open.text + text });
    },
    end(chat: string, now: number): Turn | null {
      const open = heard.get(chat);
      heard.delete(chat);
      const words = open && titleFromTurn(open.text);
      if (!open || !words) {
        return null;
      }
      const turn = { from: open.from, to: now, words };
      done.push(turn);

      return turn;
    },
    of: (at: number): TurnWords | null => done.find((turn) => at >= turn.from && at <= turn.to)?.words ?? null
  };
}
