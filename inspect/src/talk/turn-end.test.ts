import { describe, expect, it } from 'vitest';
import { TurnVerdict, turnVerdict } from './turn-end';

type Row = { name: string; text: string; silentMs: number; stableMs: number; expected: TurnVerdict; command?: boolean; caughtUp?: boolean };

const SETTLED = 1000;

const rows: Row[] = [
  { name: 'a finished sentence ends after 1.3 s', text: 'Make the button bigger.', silentMs: 1300, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'a finished sentence waits before 1.3 s', text: 'Make the button bigger.', silentMs: 1299, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'no punctuation still ends after 1.3 s', text: 'make the button bigger', silentMs: 1300, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'an Italian sentence ends after 1.3 s', text: 'rendi il pulsante più grande', silentMs: 1300, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'a trailing "and" waits past 1.3 s', text: 'make it bigger and', silentMs: 2000, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "and" ends at 2.2 s', text: 'make it bigger and', silentMs: 2200, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'a trailing "so" waits', text: 'it is too small so', silentMs: 2199, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "um" waits', text: 'move it to the left um', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "e" waits', text: 'sposta il titolo e', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "allora" waits', text: 'è troppo piccolo allora', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "poi" waits', text: 'cambia il colore poi', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "quindi" waits', text: 'non si vede quindi', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing "cioè" waits', text: 'lo voglio più grande cioè', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing comma waits', text: 'make the title bigger,', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing comma ends at 2.2 s', text: 'make the title bigger,', silentMs: 2200, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'an open list waits', text: 'add a header, a footer, and', silentMs: 2000, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing colon waits', text: 'I want three things:', silentMs: 1500, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a trailing ellipsis waits', text: 'well...', silentMs: 1500, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a continuation word inside the sentence does not delay it', text: 'make it bigger and bolder', silentMs: 1300, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'never before two words', text: 'yes', silentMs: 5000, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a single command word can end after 0.8 s', text: 'stop', silentMs: 800, stableMs: SETTLED, expected: TurnVerdict.End, command: true },
  { name: 'a single command word waits before 0.8 s', text: 'stop', silentMs: 799, stableMs: SETTLED, expected: TurnVerdict.Wait, command: true },
  { name: 'words that stopped arriving before the voice stopped wait up to 3.5 s', text: 'Make the button bigger.', silentMs: 3000, stableMs: SETTLED, expected: TurnVerdict.Wait, caughtUp: false },
  { name: 'words that stopped arriving before the voice stopped end at 3.5 s', text: 'Make the button bigger.', silentMs: 3500, stableMs: SETTLED, expected: TurnVerdict.End, caughtUp: false },
  { name: 'two words can end', text: 'sì vai', silentMs: 1300, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'a short command phrase ends after 0.8 s', text: 'sì vai', silentMs: 800, stableMs: SETTLED, expected: TurnVerdict.End, command: true },
  { name: 'a sentence that only starts like a command still waits 1.3 s', text: 'sì vai avanti con la pagina', silentMs: 800, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'a command that asks for more still waits', text: 'stop and', silentMs: 800, stableMs: SETTLED, expected: TurnVerdict.Wait, command: true },
  { name: 'empty text never ends', text: '', silentMs: 60000, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'text still changing waits', text: 'Make the button bigger.', silentMs: 1200, stableMs: 100, expected: TurnVerdict.Wait },
  { name: 'text stable for 300 ms is enough', text: 'Make the button bigger.', silentMs: 1300, stableMs: 300, expected: TurnVerdict.End },
  { name: 'a question mark ends after 1.3 s', text: 'Can you make it blue?', silentMs: 1300, stableMs: SETTLED, expected: TurnVerdict.End },
  { name: 'case does not matter', text: 'Make it bigger AND', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait },
  { name: 'trailing spaces do not matter', text: 'make it bigger and   ', silentMs: 1200, stableMs: SETTLED, expected: TurnVerdict.Wait }
];

describe('the end of a turn', () => {
  it.each(rows)('$name', ({ text, silentMs, stableMs, expected, command, caughtUp }) => {
    expect(turnVerdict({ text, silentMs, stableMs, command, caughtUp })).toBe(expected);
  });
});
