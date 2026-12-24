import type { Download } from './figma-components';

type Deps = { fetch?: typeof fetch; trusted: string | null };

const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const HTTP_OK = 200;
const RIFF_END = 8;

const FORMATS: { extension: string; is: (bytes: Buffer) => boolean }[] = [
  { extension: 'png', is: (bytes) => bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  { extension: 'jpg', is: (bytes) => bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  { extension: 'gif', is: (bytes) => bytes.subarray(0, 4).toString('latin1') === 'GIF8' },
  { extension: 'webp', is: (bytes) => bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(RIFF_END, RIFF_END + 4).toString('latin1') === 'WEBP' }
];

function allowed(link: string, trusted: string | null): boolean {
  try {
    const { protocol, origin } = new URL(link);

    return protocol === 'https:' || origin === trusted;
  } catch {
    return false;
  }
}

export function imageDownload({ fetch: send = fetch, trusted }: Deps): Download {
  const origin = trusted ? new URL(trusted).origin : null;

  return async (link) => {
    if (!allowed(link, origin)) {
      return { ok: false, reason: 'The link is not https' };
    }
    let response: Response;
    try {
      response = await send(link, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      return { ok: false, reason: 'Figma could not be reached' };
    }
    if (response.status !== HTTP_OK) {
      return { ok: false, reason: `Figma answered ${response.status}` };
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_BYTES) {
      return { ok: false, reason: 'Larger than 10 MB' };
    }
    const format = FORMATS.find(({ is }) => is(bytes));

    return format ? { ok: true, bytes, extension: format.extension } : { ok: false, reason: 'Not a PNG, JPEG, GIF or WebP image' };
  };
}
