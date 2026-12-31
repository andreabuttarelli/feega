export type UpdateInfo = {
  versionCode: number;
  version: string;
  url: string;
  sha256: string;
};

const MAX_VERSION_LEN = 32;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

function parseUrl(value: string, base?: URL): URL | null {
  try {
    return base ? new URL(value, base) : new URL(value);
  } catch {
    return null;
  }
}

export function readUpdate(json: unknown, updateUrl: string, installed: number): UpdateInfo | null {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return null;
  }

  const base = parseUrl(updateUrl);
  if (!base || !ALLOWED_PROTOCOLS.has(base.protocol)) {
    return null;
  }

  const record = json as Record<string, unknown>;
  const code = record.versionCode;
  if (typeof code !== 'number' || !Number.isSafeInteger(code) || code <= 0 || code <= installed) {
    return null;
  }

  const rawVersion = record.version;
  if (typeof rawVersion !== 'string') {
    return null;
  }

  const version = rawVersion.trim();
  if (version.length === 0 || version.length > MAX_VERSION_LEN) {
    return null;
  }

  const rawHash = record.sha256;
  if (typeof rawHash !== 'string' || !SHA256_PATTERN.test(rawHash)) {
    return null;
  }

  const file = record.file;
  if (typeof file !== 'string' || file.trim().length === 0) {
    return null;
  }

  const resolved = parseUrl(file, base);
  if (!resolved || resolved.origin !== base.origin) {
    return null;
  }

  return {
    versionCode: code,
    version,
    url: resolved.href,
    sha256: rawHash.toLowerCase()
  };
}
