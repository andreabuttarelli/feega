import type { ComponentRef, PropLink } from './emit-shared';
import { importPath } from './safe';

export type Links = Record<string, ComponentRef>;

export const LINKS_FILE = '.feega/figma-links.json';

const VERSION = 1;
const PROP_KEY = /^[a-z][A-Za-z0-9]{0,47}$/;
const OPTION = /^[A-Za-z0-9 _-]{1,48}$/;
const EXPORT_NAME = /^[A-Z][A-Za-z0-9]{0,47}$/;

function validLink(value: unknown): value is PropLink {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { from, to, values } = value as Partial<PropLink>;
  const pairs = values === undefined ? [] : typeof values === 'object' && values !== null ? Object.entries(values) : null;

  return typeof from === 'string' && PROP_KEY.test(from) && (to === null || (typeof to === 'string' && PROP_KEY.test(to))) && pairs !== null && pairs.every(([a, b]) => OPTION.test(a) && typeof b === 'string' && OPTION.test(b));
}

function valid(value: unknown): value is ComponentRef {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { name, path, named, mapping } = value as Partial<ComponentRef>;

  return typeof name === 'string' && EXPORT_NAME.test(name) && typeof path === 'string' && importPath(path) !== null && typeof named === 'boolean' && (mapping === undefined || (Array.isArray(mapping) && mapping.every(validLink)));
}

export function parseLinks(text: string | null): Links {
  if (!text) {
    return {};
  }
  try {
    const parsed = JSON.parse(text) as { version?: number; links?: Record<string, unknown> };
    if (parsed.version !== VERSION || typeof parsed.links !== 'object' || parsed.links === null) {
      return {};
    }

    return Object.fromEntries(Object.entries(parsed.links).filter(([, ref]) => valid(ref))) as Links;
  } catch {
    return {};
  }
}

export const serializeLinks = (links: Links): string => `${JSON.stringify({ version: VERSION, links }, null, 2)}\n`;
