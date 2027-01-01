const MB = 1024 * 1024;
const FILE_SCHEME = 'file:';
const WINDOWS_DRIVE = /^\/[A-Za-z]:/;

export const MAX_IMAGE_BYTES = 5 * MB;
export const MAX_FILE_BYTES = 20 * MB;
export const LIMITS = { files: 10, images: 5 };

export enum Kind {
  Image = 'image',
  Pdf = 'pdf',
  Text = 'text',
  Code = 'code',
  Other = 'other',
  Reference = 'reference',
  Folder = 'folder'
}

export enum Handling {
  Inline = 'inline',
  Save = 'save',
  Relative = 'relative',
  Absolute = 'absolute'
}

type Row = { label: string; handling: Handling; maxBytes: number | null; extensions: string[]; mimePrefix: string | null; note: string | null };

const row = (label: string, handling: Handling, maxBytes: number | null, extensions: string[] = [], mimePrefix: string | null = null, note: string | null = null): Row => ({ label, handling, maxBytes, extensions, mimePrefix, note });

const TEXT_EXTENSIONS = ['txt', 'md', 'mdx', 'json', 'csv', 'tsv', 'yaml', 'yml', 'toml', 'xml', 'log', 'ini', 'env', 'rst'];
const CODE_EXTENSIONS = ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'svelte', 'vue', 'astro', 'html', 'css', 'scss', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'cs', 'php', 'sh', 'sql', 'graphql'];

export const KINDS: Record<Kind, Row> = {
  [Kind.Image]: row('Images', Handling.Inline, MAX_IMAGE_BYTES, ['png', 'jpg', 'jpeg', 'webp', 'gif'], 'image/'),
  [Kind.Pdf]: row('PDFs', Handling.Save, MAX_FILE_BYTES, ['pdf']),
  [Kind.Text]: row('Text files', Handling.Save, MAX_FILE_BYTES, TEXT_EXTENSIONS, 'text/'),
  [Kind.Code]: row('Code files', Handling.Save, MAX_FILE_BYTES, CODE_EXTENSIONS),
  [Kind.Other]: row('Files', Handling.Save, MAX_FILE_BYTES, [], null, 'binary or unknown type, it may not be readable'),
  [Kind.Reference]: row('Files', Handling.Relative, null),
  [Kind.Folder]: row('Folders', Handling.Absolute, null, [], null, 'folder, explore it with your tools')
};

const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const extensionOf = (name: string): string => (name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '');

const MATCHED: Kind[] = [Kind.Image, Kind.Pdf, Kind.Text, Kind.Code];

export function kindOf(name: string, mimeType: string): Kind {
  const extension = extensionOf(name);
  const byExtension = MATCHED.find((kind) => KINDS[kind].extensions.includes(extension));
  if (byExtension) {
    return byExtension;
  }
  if (IMAGE_MIMES.has(mimeType)) {
    return Kind.Image;
  }

  return MATCHED.find((kind) => kind !== Kind.Image && KINDS[kind].mimePrefix !== null && mimeType.startsWith(KINDS[kind].mimePrefix!)) ?? Kind.Other;
}

export type Candidate = { name: string; mimeType: string; size: number; path?: string };

export type Held = { images: number; total: number };

export type Admitted<T extends Candidate> = { accepted: T[]; refusals: string[] };

const megabytes = (bytes: number): string => (bytes / MB).toFixed(1);

const TOO_BIG = (name: string, size: number, row: Row): string => `"${name}" is ${megabytes(size)} MB. ${row.label} can be up to ${row.maxBytes! / MB} MB.`;

const LEFT_OUT = (name: string, why: string): string => `"${name}" left out: ${why}.`;

export const unreadable = (name: string): string => `"${name}" couldn't be read. If it is a folder, drag it from the Explorer.`;

export function admit<T extends Candidate>(held: Held, incoming: T[], takesImages: boolean): Admitted<T> {
  const accepted: T[] = [];
  const refusals: string[] = [];
  let images = held.images;
  let total = held.total;

  for (const candidate of incoming) {
    const kind = candidate.path ? Kind.Reference : kindOf(candidate.name, candidate.mimeType);
    const limit = KINDS[kind];
    const image = kind === Kind.Image;

    if (image && !takesImages) {
      refusals.push(LEFT_OUT(candidate.name, "this agent can't read images"));
      continue;
    }

    if (limit.maxBytes !== null && candidate.size > limit.maxBytes) {
      refusals.push(TOO_BIG(candidate.name, candidate.size, limit));
      continue;
    }

    if (image && images >= LIMITS.images) {
      refusals.push(LEFT_OUT(candidate.name, `a message takes up to ${LIMITS.images} images`));
      continue;
    }

    if (total >= LIMITS.files) {
      refusals.push(LEFT_OUT(candidate.name, `a message takes up to ${LIMITS.files} attachments`));
      continue;
    }

    accepted.push(candidate);
    total++;
    images += image ? 1 : 0;
  }

  return { accepted, refusals };
}

export const mentionOf = (kind: Kind, path: string): string => {
  const note = KINDS[kind].note;

  return note ? `@${path} (${note})` : `@${path}`;
};

const STORED_FOLDER = /^@.*[\\/]\.feega[\\/]attachments[\\/][0-9a-f]{16}[\\/][\w-]+[\\/]/gm;

export const shortMentions = (text: string): string => text.replace(STORED_FOLDER, '@');

export type DropData = { uriList?: string; vscodeUriList?: string; resourceUrls?: string };

function pathOfUri(uri: string): string | null {
  const url = URL.canParse(uri) ? new URL(uri) : null;
  if (!url || url.protocol !== FILE_SCHEME) {
    return null;
  }
  const decoded = decodeURIComponent(url.pathname);
  const path = WINDOWS_DRIVE.test(decoded) ? decoded.slice(1) : decoded;

  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

const linesOf = (list: string | undefined): string[] => (list ?? '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '' && !line.startsWith('#'));

function urlsOf(json: string | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(json ?? '[]');

    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function pathsOfDrop({ uriList, vscodeUriList, resourceUrls }: DropData): string[] {
  const uris = [...linesOf(uriList), ...linesOf(vscodeUriList), ...urlsOf(resourceUrls)];
  const paths = uris.flatMap((uri) => pathOfUri(uri) ?? []);

  return [...new Set(paths)];
}

export type Attached = { name: string; data: string } | { name: string; path: string };
