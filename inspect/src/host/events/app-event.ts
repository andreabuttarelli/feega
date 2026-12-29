const DEPTH_MAX = 6;
const TEXT_MAX = 120;
const LONG_TEXT_KEY = /body|html|raw|snippet|description|text|preview|content|payload|blocks|embeds|^message$|note|answer/i;
const SAFE_KEY = /^(id|type|ts|date|timestamp|subject|title|url|link|permalink|name|username|user|author|sender|from|to|channel)$|(_id|_at|_url|_type|_name)$|[a-z](Id|At)$/;
const HIDDEN_KEY = /attachment|token|secret|password|authorization|cookie|api_?key|credential/i;
const SECRET_VALUE = /\b(sk|pk|ghp|gho|ghs|xox[abp]|fmc|feega)[-_][A-Za-z0-9_-]{12,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]+/g;
const PROSE = /[\r\n]/;
const HIDDEN = '[hidden]';

enum Keep {
  Short = 'short',
  SafeOnly = 'safe-only'
}

function kept(key: string, value: unknown, depth: number, keep: Keep): unknown {
  if (HIDDEN_KEY.test(key)) {
    return undefined;
  }
  const nested = value !== null && typeof value === 'object';
  const inside = LONG_TEXT_KEY.test(key) ? Keep.SafeOnly : keep;
  if (nested) {
    return depth < DEPTH_MAX ? cleaned(value, depth + 1, inside) : undefined;
  }
  if (LONG_TEXT_KEY.test(key) || (keep === Keep.SafeOnly && !SAFE_KEY.test(key))) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return value;
  }

  return PROSE.test(value) ? undefined : value.replace(SECRET_VALUE, HIDDEN).slice(0, TEXT_MAX);
}

function cleaned(value: object, depth: number, keep: Keep): unknown {
  if (Array.isArray(value)) {
    return value.map((each) => kept('', each, depth, keep)).filter((each) => each !== undefined);
  }

  return Object.fromEntries(
    Object.entries(value)
      .map(([key, each]) => [key, kept(key, each, depth, keep)])
      .filter(([, each]) => each !== undefined)
  );
}

export const withoutText = (value: unknown): unknown => (value !== null && typeof value === 'object' ? cleaned(value, 0, Keep.Short) : undefined);
