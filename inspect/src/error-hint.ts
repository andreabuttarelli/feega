export const MAX_HINT = 120;
const MAX_FILE = 40;
const MAX_DISTINCT = 50;

type Scrub = [RegExp, string];

const SCRUBS: Scrub[] = [
  [/https?:\/\/[^\s'"()<>]+/gi, '<url>'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>'],
  [/(?:[A-Za-z]:)?(?:[\\/][^\s'"()<>\\/]+){2,}[\\/]?/g, '<path>'],
  [/\d+/g, '#'],
  [/\s+/g, ' ']
];

const FILE_NAME = /^[A-Za-z0-9._-]+$/;
const BUILD_HASH = /-[0-9a-f]{8}(?=\.js$)/;
const FRAME = /((?:https?:\/\/|\/|[A-Za-z]:\\)[^\s()]+?):\d+:\d+/;

export const anonymised = (message: string): string => SCRUBS.reduce((text, [pattern, to]) => text.replace(pattern, to), message).trim().slice(0, MAX_HINT);

const basenameOf = (source: string | undefined): string | null => {
  const name = (source?.split(/[?#]/)[0].split(/[\\/]/).at(-1) ?? '').replace(BUILD_HASH, '');

  return name.length > 0 && name.length <= MAX_FILE && FILE_NAME.test(name) ? name : null;
};

type Thrown = { message?: unknown; stack?: unknown };

export function hintOf(reason: unknown, filename: string | undefined): string | undefined {
  if (typeof reason !== 'object' || reason === null || typeof (reason as Thrown).message !== 'string') {
    return undefined;
  }
  const thrown = reason as { message: string; stack?: unknown };
  const frame = typeof thrown.stack === 'string' ? thrown.stack.match(FRAME)?.[1] : undefined;
  const file = basenameOf(filename) ?? basenameOf(frame);
  const text = anonymised(thrown.message);
  const hint = file ? `${file}: ${text}` : text;

  return hint.slice(0, MAX_HINT) || undefined;
}

export function errorOnce(): (errorClass: string, hint: string | undefined) => boolean {
  const seen = new Set<string>();

  return (errorClass, hint) => {
    const key = `${errorClass}|${hint ?? ''}`;
    if (seen.has(key) || seen.size >= MAX_DISTINCT) {
      return false;
    }
    seen.add(key);

    return true;
  };
}
