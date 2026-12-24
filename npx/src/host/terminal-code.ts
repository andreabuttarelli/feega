import { renderUnicodeCompact } from 'uqr';

const BLACK_ON_WHITE = '\u001b[30;47m';
const RESET = '\u001b[0m';
const QUIET_ZONE = 2;

export function terminalCode(link: string): string {
  const rows = renderUnicodeCompact(link, { border: QUIET_ZONE, invert: true }).split('\n');

  return ['', ...rows.map((row) => `${BLACK_ON_WHITE}${row}${RESET}`), '', 'feega pair: scan this with your iPhone. It works once, for two minutes.', `feega pair: or open ${link}`, ''].join('\n');
}
