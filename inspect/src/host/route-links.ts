const PATH = String.raw`(\/[^"'\x60$\s{}<>?#)]*)`;
const ATTRIBUTE = new RegExp(String.raw`\b(?:href|to|action|url|path)\s*[=:]\s*\{?\s*(["'\x60])${PATH}(?:[?#][^"'\x60$]*)?\1`, 'g');
const CALL = new RegExp(String.raw`\b(?:goto|push|replace|redirect|navigate)\(\s*(["'\x60])${PATH}(?:[?#][^"'\x60$]*)?\1`, 'g');
const MARKDOWN = new RegExp(String.raw`\]\(${PATH}(?:[?#][^)]*)?\)`, 'g');
const ASSET = /\.[a-z0-9]{2,5}$/i;
const PROTOCOL_RELATIVE = /^\/\//;
const TRAILING_SLASH = /\/$/;
const PATH_GROUP = 2;
const MARKDOWN_GROUP = 1;

const COMMENTS = /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm;
const NON_NEWLINE = /[^\n]/g;

export enum LinkKind {
  Attribute = 'attribute',
  Call = 'call',
  Markdown = 'markdown'
}

export type LinkRef = { to: string; line: number; col: number; kind: LinkKind };

const HOME = '/';

const blanked = (source: string): string => source.replace(COMMENTS, (comment) => comment.replace(NON_NEWLINE, ' '));

const lineAt = (text: string, index: number): number => text.slice(0, index).split('\n').length;

const colAt = (text: string, index: number): number => index - text.lastIndexOf('\n', index - 1);

function refsMatching(text: string, pattern: RegExp, group: number, kind: LinkKind): LinkRef[] {
  return [...text.matchAll(pattern)].map((match) => ({ to: match[group].replace(TRAILING_SLASH, ''), line: lineAt(text, match.index), col: colAt(text, match.index), kind }));
}

const isFlowPath = ({ to }: LinkRef) => !PROTOCOL_RELATIVE.test(to) && !ASSET.test(to);

function refsIn(source: string): LinkRef[] {
  const text = blanked(source);
  const found = [...refsMatching(text, ATTRIBUTE, PATH_GROUP, LinkKind.Attribute), ...refsMatching(text, CALL, PATH_GROUP, LinkKind.Call), ...refsMatching(text, MARKDOWN, MARKDOWN_GROUP, LinkKind.Markdown)];

  return found.filter(isFlowPath);
}

export const linksOf = (source: string): string[] => [...new Set(refsIn(source).map(({ to }) => to).filter((path) => path !== ''))];

export const flowLinksOf = (source: string): string[] => [...new Set(refsIn(source).map(({ to }) => to || HOME))];

export const flowRefsOf = (source: string): LinkRef[] => refsIn(source).map((ref) => ({ ...ref, to: ref.to || HOME }));
