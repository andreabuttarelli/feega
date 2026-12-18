const ASSIGN = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/;
const TABLE = /^\[/;
const MULTI = ['"""', "'''"];

const trimBlock = (rows: string[]): string => rows.join('\n').replace(/^\n/, '').replace(/\n+$/, '');

const scalar = (raw: string): string => {
  const text = raw.trim();
  const quote = text[0];
  if ((quote === '"' || quote === "'") && text.lastIndexOf(quote) > 0) {
    return text.slice(1, text.lastIndexOf(quote));
  }

  return text.replace(/\s+#.*$/, '');
};

export function tomlOf(text: string): Record<string, string> {
  const doc: Record<string, string> = {};
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let inTable = false;

  for (let at = 0; at < lines.length; at++) {
    const line = lines[at].trim();
    if (TABLE.test(line)) {
      inTable = true;
      continue;
    }
    const match = ASSIGN.exec(line);
    if (inTable || !match) {
      continue;
    }
    const fence = MULTI.find((mark) => match[2].startsWith(mark));
    if (!fence) {
      doc[match[1]] = scalar(match[2]);
      continue;
    }
    const first = match[2].slice(fence.length);
    if (first.includes(fence)) {
      doc[match[1]] = first.slice(0, first.indexOf(fence));
      continue;
    }
    const rows = [first];
    while (++at < lines.length && !lines[at].includes(fence)) {
      rows.push(lines[at]);
    }
    doc[match[1]] = trimBlock(rows);
  }

  return doc;
}
