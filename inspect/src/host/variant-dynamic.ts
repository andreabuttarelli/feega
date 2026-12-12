import { hasGenerator } from './route-entries';

const VALUE = /^[\w.~%-]+$/;
const OWNER = String.raw`(?:\(await\s+[\w$.]+\)|[A-Za-z_$][\w$]*(?:\(\))?)`;
const SOURCE = String.raw`(?:\(await\s+(?:[\w$]+\.)?params\)|(?:${OWNER}\.)?params|use(?:Route|Params)\(\)(?:\.params)?|(?:\$?page|\$?route)\.params|await\s+(?:[\w$]+\.)?params)`;
const DESTRUCTURE = new RegExp(String.raw`\b(const|let)\s*\{([^{}]*)\}\s*=\s*${SOURCE}\s*;?`, 'g');
const SIGNATURE = /\{[^{}]*\bparams\b[^{}]*\}(?=\s*(?::|\)|=>|,\s*\{))/g;
const TYPED = /\bparams\s*:\s*(?:Promise<\s*)?\{[^{}]*\}\s*>?/g;
const LEFTOVER = /\bparams\b|\buseParams\b/;
const PICK = /^\s*([\w$]+)\s*(?::\s*([\w$]+))?\s*$/;

const quoted = (value: string) => `'${value}'`;

function destructured(text: string, values: Record<string, string>): string | null {
  let unsafe = false;
  const out = text.replace(DESTRUCTURE, (_whole, keyword: string, picks: string) => {
    const lines = picks.split(',').filter((pick) => pick.trim());
    const declared = lines.map((pick) => {
      const found = PICK.exec(pick);
      const key = found?.[1];
      if (!found || !key || !(key in values)) {
        unsafe = true;
        return '';
      }

      return `${keyword} ${found[2] ?? key} = ${quoted(values[key])};`;
    });

    return declared.join(' ');
  });

  return unsafe ? null : out;
}

function substituted(text: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((out, [name, value]) => {
    const dotted = new RegExp(String.raw`(?:${SOURCE})\.${name}\b`, 'g');
    const indexed = new RegExp(String.raw`(?:${SOURCE})\[\s*['"]${name}['"]\s*\]`, 'g');

    return out.replace(dotted, quoted(value)).replace(indexed, quoted(value));
  }, text);
}

export function staticallyInlined(text: string, values: Record<string, string>): string | null {
  if (!Object.values(values).every((value) => VALUE.test(value)) || hasGenerator(text)) {
    return null;
  }
  const picked = destructured(text, values);
  if (picked === null) {
    return null;
  }
  const out = substituted(picked, values);
  const rest = out.replace(SIGNATURE, '').replace(TYPED, '');

  return LEFTOVER.test(rest) ? null : out;
}
