export enum PieceKind {
  Text = 'text',
  Token = 'token'
}

export type Piece = { kind: PieceKind; text: string };

function groupEnd(template: string, from: number): number {
  const double = template.startsWith('{{', from);
  if (double) {
    const close = template.indexOf('}}', from + 2);

    return close < 0 ? -1 : close + 2;
  }
  let depth = 0;
  for (let at = from; at < template.length; at += 1) {
    depth += template[at] === '{' ? 1 : template[at] === '}' ? -1 : 0;
    if (depth === 0) {
      return at + 1;
    }
  }

  return -1;
}

export function piecesOf(template: string): Piece[] {
  const out: Piece[] = [];
  let text = '';
  let at = 0;
  while (at < template.length) {
    const end = template[at] === '{' ? groupEnd(template, at) : -1;
    if (end < 0) {
      text += template[at];
      at += 1;
      continue;
    }
    out.push({ kind: PieceKind.Text, text });
    out.push({ kind: PieceKind.Token, text: template.slice(at, end) });
    text = '';
    at = end;
  }
  out.push({ kind: PieceKind.Text, text });

  return out;
}

export const tokensOf = (template: string): string[] => piecesOf(template).filter((piece) => piece.kind === PieceKind.Token).map((piece) => piece.text);

export const joinPieces = (pieces: Piece[]): string => pieces.map((piece) => piece.text).join('');

export const hasTokens = (template: string): boolean => tokensOf(template).length > 0;

export const sameTokens = (a: string, b: string): boolean => JSON.stringify(tokensOf(a).sort()) === JSON.stringify(tokensOf(b).sort());

const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;

export function renderedPattern(template: string): RegExp {
  const body = piecesOf(template)
    .map((piece) => (piece.kind === PieceKind.Token ? '(.+?)' : piece.text.replace(REGEX_SPECIALS, '\\$&').replace(/\s+/g, '\\s+')))
    .join('');

  return new RegExp(`^\\s*${body}\\s*$`, 's');
}

export const rendersAs = (template: string, rendered: string): boolean => hasTokens(template) && renderedPattern(template).test(rendered);
