const EXPORT_PREFIX = /^(\s*(?:export\s+)?)/;
const COMMENT = '#';
const LINE_BREAK = /[\r\n]/;
const PLAIN_SAFE = /^[^\s#"'=]+$/;
const LINE_PARTS = /[^\r\n]*(\r\n|\n|\r)?/g;

export type EnvVar = { key: string; value: string };

function readQuoted(raw: string): string {
  const quote = raw[0];
  if (quote === "'") {
    const end = raw.indexOf("'", 1);
    return end > 0 ? raw.slice(1, end) : raw;
  }

  let out = '';
  for (let i = 1; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length && (raw[i + 1] === '"' || raw[i + 1] === '\\')) {
      out += raw[i + 1];
      i += 1;
      continue;
    }
    if (ch === '"') {
      return out;
    }
    out += ch;
  }

  return raw;
}

function valueOf(raw: string): string {
  if (raw[0] === '"' || raw[0] === "'") {
    return readQuoted(raw);
  }

  return raw.replace(/\s+#.*$/, '');
}

export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, '');
    const eq = line.indexOf('=');
    if (!line || line.startsWith(COMMENT) || eq < 1) {
      continue;
    }
    out[line.slice(0, eq).trim()] = valueOf(line.slice(eq + 1).trim());
  }

  return out;
}

function quoteValue(value: string): string {
  if (LINE_BREAK.test(value)) {
    throw new Error('Env value cannot contain a line break.');
  }
  if (PLAIN_SAFE.test(value)) {
    return value;
  }
  if (!value.includes("'")) {
    return `'${value}'`;
  }

  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function keyOfLine(content: string): { prefix: string; key: string } | null {
  const trimmed = content.trim();
  if (!trimmed || trimmed.startsWith(COMMENT)) {
    return null;
  }

  const lead = EXPORT_PREFIX.exec(content)?.[1] ?? '';
  const rest = content.slice(lead.length);
  const eq = rest.indexOf('=');
  if (eq < 1) {
    return null;
  }

  return { prefix: lead, key: rest.slice(0, eq).trim() };
}

export function withEnv(text: string, vars: readonly EnvVar[]): string {
  const updates = new Map<string, string>();
  for (const entry of vars) {
    updates.set(entry.key, quoteValue(entry.value));
  }

  const placed = new Set<string>();
  const lines = [...text.matchAll(LINE_PARTS)].filter((part) => part[0] !== '').map((part) => {
    const eol = part[1] ?? '';
    const content = part[0].slice(0, part[0].length - eol.length);
    const parsed = keyOfLine(content);
    if (!parsed || !updates.has(parsed.key)) {
      return part[0];
    }

    placed.add(parsed.key);
    return `${parsed.prefix}${parsed.key}=${updates.get(parsed.key)}${eol}`;
  });

  const missing = [...updates].filter(([key]) => !placed.has(key)).map(([key, formatted]) => `${key}=${formatted}`);
  if (!missing.length) {
    return lines.join('');
  }

  const head = lines.join('');
  const sep = head.length > 0 && !LINE_BREAK.test(head[head.length - 1]) ? '\n' : '';
  return `${head}${sep}${missing.join('\n')}\n`;
}
