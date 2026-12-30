export const NAMES_ENV = 'FEEGA_APP_ENV_NAMES';
const HIDDEN = '[hidden]';
const MIN_VALUE_CHARS = 4;
const MIN_LINE_CHARS = 6;
const URL_PASSWORD = /^[a-z][a-z0-9+.-]*:\/\/[^:@/\s]*:([^@/]+)@/i;

const MACHINE_CREDENTIAL = /fmc_[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

export type Redactor = (text: string) => string;

function formsOf(value: string): string[] {
  const lines = value.split(/\r?\n/).map((line) => line.trim());
  const password = URL_PASSWORD.exec(value)?.[1];

  return [
    value,
    ...(lines.length > 1 ? lines.filter((line) => line.length >= MIN_LINE_CHARS) : []),
    encodeURIComponent(value),
    Buffer.from(value).toString('base64'),
    ...(password ? [password] : [])
  ];
}

export function redactorOf(env: Record<string, string | undefined>): Redactor {
  let cachedNames = '';
  let cachedValues = '';
  let secrets: string[] = [];

  return (text) => {
    const rawNames = env[NAMES_ENV] ?? '';
    const names = rawNames.split(',').filter(Boolean);
    const values = names.map((name) => env[name]).filter((value): value is string => Boolean(value) && value!.length >= MIN_VALUE_CHARS);
    const valuesKey = values.join('\0');
    if (rawNames !== cachedNames || valuesKey !== cachedValues) {
      cachedNames = rawNames;
      cachedValues = valuesKey;
      secrets = [...new Set(values.flatMap(formsOf))].filter((form) => form.length >= MIN_VALUE_CHARS).sort((a, b) => b.length - a.length);
    }

    return secrets.reduce((shown, secret) => shown.split(secret).join(HIDDEN), text).replace(MACHINE_CREDENTIAL, HIDDEN);
  };
}
