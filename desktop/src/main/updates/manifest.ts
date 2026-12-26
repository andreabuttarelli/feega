export type ManifestFile = { url: string; sha512: string };

export type Release = { version: string; files: Partial<Record<string, ManifestFile>> };

export type Manifest = Release & { next?: Release & { minimumSystemVersion: string } };

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export const urlAllowed = (raw: string): boolean => {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
};

const fileOf = (value: unknown): ManifestFile | null => {
  const file = value as Partial<ManifestFile> | null;
  return file && typeof file.url === 'string' && typeof file.sha512 === 'string' && urlAllowed(file.url) ? { url: file.url, sha512: file.sha512 } : null;
};

const parseRelease = (raw: unknown): Release | null => {
  const manifest = raw as { version?: unknown; files?: unknown } | null;
  if (!manifest || typeof manifest.version !== 'string' || typeof manifest.files !== 'object' || manifest.files === null) {
    return null;
  }
  const files: Release['files'] = {};
  for (const [arch, value] of Object.entries(manifest.files)) {
    const file = fileOf(value);
    if (file) {
      files[arch] = file;
    }
  }
  return { version: manifest.version, files };
};

export const parseManifest = (raw: unknown): Manifest | null => {
  const manifest = parseRelease(raw);
  if (!manifest) {
    return null;
  }
  const { next } = raw as { next?: { minimumSystemVersion?: unknown } };
  const release = parseRelease(next);
  if (!release || typeof next?.minimumSystemVersion !== 'string') {
    return manifest;
  }
  return { ...manifest, next: { ...release, minimumSystemVersion: next.minimumSystemVersion } };
};

export const releaseFor = (manifest: Manifest, system: string): Release => {
  const { next } = manifest;
  if (!next || system.localeCompare(next.minimumSystemVersion, undefined, { numeric: true }) < 0) {
    return manifest;
  }
  return next;
};

export const fileFor = (release: Release, arch: string): ManifestFile | null => release.files[arch] ?? null;
