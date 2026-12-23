import type { ComponentRef } from './emit-shared';
import { importPath } from './safe';

export type Links = Record<string, ComponentRef>;

export const LINKS_FILE = '.feega/figma-links.json';

const VERSION = 1;
const EXPORT_NAME = /^[A-Z][A-Za-z0-9]{0,47}$/;

function valid(value: unknown): value is ComponentRef {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { name, path, named } = value as Partial<ComponentRef>;

  return typeof name === 'string' && EXPORT_NAME.test(name) && typeof path === 'string' && importPath(path) !== null && typeof named === 'boolean';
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
