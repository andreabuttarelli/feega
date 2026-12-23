const PAGE_WAIT_MS = 5_000;
const BUNDLE_WAIT_MS = 180_000;
const BUNDLE_REFERENCE = /(?:href|src)="([^"]*\.bundle[^"]*)"/;

const decoded = (reference: string) => reference.replace(/&amp;/g, '&');

export async function firstBundle(url: string): Promise<void> {
  const page = await fetch(url, { headers: { accept: 'text/html' }, signal: AbortSignal.timeout(PAGE_WAIT_MS) }).catch(() => null);
  const reference = (await page?.text().catch(() => ''))?.match(BUNDLE_REFERENCE)?.[1];
  if (!reference) {
    return;
  }

  const bundle = await fetch(new URL(decoded(reference), url), { signal: AbortSignal.timeout(BUNDLE_WAIT_MS) }).catch(() => null);
  await bundle?.arrayBuffer().catch(() => undefined);
}
