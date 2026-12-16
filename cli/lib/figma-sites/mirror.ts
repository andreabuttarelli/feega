import type { Crawled } from './crawl';
import { toAstro, pageFileOf } from './astro-page';
import { withKeepText } from './keep-text';
import type { Asset, Files } from './ports';
import { isTextType, localPathOf, rewriteText } from './rewrite';

const ASSET_EXTENSIONS = 'woff2?|ttf|otf|png|jpe?g|webp|gif|svg|avif|ico|mp4|webm|css|js|mjs|json|lottie|riv';
const ASSET_URL = new RegExp(`\\.(${ASSET_EXTENSIONS})(\\?|$)`, 'i');
const ABSOLUTE_URL = /(?:https?:)?\\?\/\\?\/[a-z0-9.-]+\.[a-z]{2,}(?:[^\s"'()<>\\]|\\\/)*/gi;
const ROOT_RELATIVE = new RegExp(`["'(=,]\\s*(\\/[A-Za-z0-9_./%-]+\\.(?:${ASSET_EXTENSIONS}))(?:\\?[^"')\\s]*)?`, 'gi');
const COMPLETION_ROUNDS = 3;

const hostsOf = (urls: Iterable<string>): Set<string> => new Set([...urls].map((url) => new URL(url).host));

export function assetCandidates(text: string, base: string, hosts: Set<string>): Set<string> {
  const found = new Set<string>();
  for (const match of text.matchAll(ABSOLUTE_URL)) {
    const raw = match[0].replace(/\\\//g, '/');
    const abs = tryUrl(raw.startsWith('//') ? `https:${raw}` : raw);
    if (abs && hosts.has(new URL(abs).host) && ASSET_URL.test(abs)) {
      found.add(abs);
    }
  }
  for (const match of text.matchAll(ROOT_RELATIVE)) {
    found.add(new URL(match[1], base).href);
  }

  return found;
}

function tryUrl(raw: string): string | null {
  try {
    return new URL(raw).href;
  } catch {
    return null;
  }
}

const textsOf = (assets: Map<string, Asset>, docs: Crawled['docs']): [string, string][] => [
  ...[...assets].filter(([, asset]) => isTextType(asset.contentType)).map(([url, asset]): [string, string] => [url, asset.body.toString('utf8')]),
  ...docs.map((doc): [string, string] => [doc.url, doc.html])
];

async function fetchMissing(assets: Map<string, Asset>, docs: Crawled['docs'], get: (url: string) => Promise<Asset | null>): Promise<number> {
  const hosts = hostsOf(assets.keys());
  let added = 0;
  for (const [base, text] of textsOf(assets, docs)) {
    for (const candidate of assetCandidates(text, base, hosts)) {
      if (assets.has(candidate)) {
        continue;
      }

      const asset = await get(candidate);
      if (asset) {
        assets.set(candidate, asset);
        added++;
      }
    }
  }

  return added;
}

export async function completeAssets(assets: Map<string, Asset>, docs: Crawled['docs'], get: (url: string) => Promise<Asset | null>): Promise<void> {
  for (let round = 0; round < COMPLETION_ROUNDS; round++) {
    if (!(await fetchMissing(assets, docs, get))) {
      return;
    }
  }
}

const hasQuery = (url: string): boolean => new URL(url).search !== '';

const worstFirst = ([urlA, a]: [string, Asset], [urlB, b]: [string, Asset]): number =>
  Number(hasQuery(urlB)) - Number(hasQuery(urlA)) || a.body.length - b.body.length;

export function mirror(crawled: Crawled, assets: Map<string, Asset>): Files {
  const { origin } = crawled;
  const urls = [...assets.keys()];
  const localOf = (abs: string) => localPathOf(origin, abs, assets.get(abs)?.contentType ?? '');
  const rewrite = (text: string) => rewriteText(text, urls, origin, localOf);
  const files: Files = {};

  for (const [url, asset] of [...assets].sort(worstFirst)) {
    files[`public${localOf(url)}`] = isTextType(asset.contentType) ? rewrite(asset.body.toString('utf8')) : asset.body;
  }
  for (const doc of crawled.docs) {
    files[pageFileOf(doc.route)] = withKeepText(toAstro(rewrite(doc.html)));
  }

  return files;
}
