const ASK = 'Use plain words a person would say, with no tool names, file paths or ids. Say what changes for the visitor or the reader.';

const TOOL_NAME = /(?:^|[\s(])(?:mcp__\w+|feega_\w+|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)(?=$|[\s).,:;])/;
const PATH = /(?:[\w.-]+\/[\w./-]+|\b[\w-]+\.(?:svelte|tsx?|jsx?|json|css|md|mjs|html|vue)\b)/;
const ID = /(?:\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{8,}\b|\b[a-z]+:[\w-]+\b)/;

const REFUSED: { pattern: RegExp; because: string }[] = [
  { pattern: TOOL_NAME, because: 'It has a tool name.' },
  { pattern: PATH, because: 'It has a file path.' },
  { pattern: ID, because: 'It has an id.' }
];

export function refusalOf(text: string): string | null {
  if (!text.trim()) {
    return `The title is empty. ${ASK}`;
  }
  const found = REFUSED.find(({ pattern }) => pattern.test(text));

  return found ? `${found.because} ${ASK}` : null;
}

export const plainTitle = (text: string, fallback: string): string => (refusalOf(text) === null ? text : fallback);
