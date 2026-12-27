import { ImportSource } from './import-sources';

export type DesignLink = { source: ImportSource; url: string; name: string };

const LINKS: { source: ImportSource; pattern: RegExp }[] = [
  { source: ImportSource.Figma, pattern: /https?:\/\/(?:www\.)?figma\.com\/(?:file|design|board|proto)\/[A-Za-z0-9]+(?:\/([^\s?#/]+))?[^\s]*/ },
  { source: ImportSource.Penpot, pattern: /https?:\/\/[^\s/]*penpot[^\s/]*\/#\/(?:workspace|view)[^\s]*/ }
];

const nameOf = (raw: string | undefined, source: ImportSource): string => (raw ? decodeURIComponent(raw).replace(/-/g, ' ') : `${source} file`);

export function designLinkIn(text: string): DesignLink | null {
  for (const { source, pattern } of LINKS) {
    const found = text.match(pattern);
    if (found) {
      return { source, url: found[0], name: nameOf(found[1], source) };
    }
  }

  return null;
}

const FIGMA_KEY = /figma\.com\/(?:file|design|board|proto)\/([A-Za-z0-9]+)/;

export const figmaKeyOf = (url: string): string | null => FIGMA_KEY.exec(url)?.[1] ?? null;
