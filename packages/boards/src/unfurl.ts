import type { LinkContent } from './kinds';

export type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; headers: { get: (name: string) => string | null }; text: () => Promise<string>; arrayBuffer: () => Promise<ArrayBuffer> }>;

const TIMEOUT_MS = 5000;
const MAX_PICTURE_BYTES = 600 * 1024;
const HEAD_CHARS = 200_000;

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };

const decoded = (text: string): string => text.replace(/&(amp|lt|gt|quot|apos|#39);/g, (all) => ENTITIES[all]).trim();

function metaOf(html: string, name: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const value = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    if (key === name && value) {
      return decoded(value[1] ?? value[2] ?? '');
    }
  }

  return '';
}

export function readPage(html: string, url: string): { title: string; image: string } {
  const head = html.slice(0, HEAD_CHARS);
  const title = metaOf(head, 'og:title') || decoded(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? '');
  const picture = metaOf(head, 'og:image') || metaOf(head, 'twitter:image');

  return { title, image: picture ? new URL(picture, url).href : '' };
}

async function picture(fetcher: Fetch, url: string, signal: AbortSignal): Promise<string> {
  const res = await fetcher(url, { signal });
  const mime = res.headers.get('content-type')?.split(';')[0] ?? '';
  if (!res.ok || !mime.startsWith('image/')) {
    return '';
  }
  const bytes = Buffer.from(await res.arrayBuffer());

  return bytes.length <= MAX_PICTURE_BYTES ? `data:${mime};base64,${bytes.toString('base64')}` : '';
}

export async function unfurl(fetcher: Fetch, link: LinkContent): Promise<LinkContent> {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(link.url, { signal: control.signal });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) {
      return link;
    }
    const page = readPage(await res.text(), link.url);
    const image = page.image ? await picture(fetcher, page.image, control.signal).catch(() => '') : '';

    return { ...link, title: page.title || link.title, image: image || link.image };
  } catch {
    return link;
  } finally {
    clearTimeout(timer);
  }
}
