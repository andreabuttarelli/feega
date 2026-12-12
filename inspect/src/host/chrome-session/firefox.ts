import { hostMatches, type HostFilter } from './host-match';
import type { Cookie } from './cookies';
import { tableRows } from './sqlite';

const MILLISECONDS_FROM = 1e11;
const MILLIS = 1000;
const SECTION = /^\[(.+)\]$/;

const expired = (expiry: number, nowSeconds: number) => (expiry > MILLISECONDS_FROM ? expiry / MILLIS : expiry) <= nowSeconds;

export function firefoxCookies(db: Uint8Array, filter: HostFilter, nowSeconds = Date.now() / MILLIS): Cookie[] {
  return tableRows(db, 'moz_cookies')
    .filter((row) => hostMatches(String(row.host), filter) && !expired(Number(row.expiry), nowSeconds))
    .map((row) => ({ name: String(row.name), value: String(row.value), path: String(row.path) }));
}

type Section = Record<string, string>;

function sectionsOf(ini: string): Array<{ name: string; keys: Section }> {
  const sections: Array<{ name: string; keys: Section }> = [];
  ini.split(/\r?\n/).forEach((line) => {
    const heading = line.trim().match(SECTION);
    if (heading) {
      sections.push({ name: heading[1], keys: {} });
      return;
    }
    const at = line.indexOf('=');
    if (at > 0 && sections.length > 0) {
      sections[sections.length - 1].keys[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  });

  return sections;
}

export function defaultProfile(ini: string): string | null {
  const sections = sectionsOf(ini);
  const installed = sections.find((section) => section.name.startsWith('Install') && section.keys.Default)?.keys.Default;
  if (installed) {
    return installed;
  }
  const marked = sections.find((section) => section.name.startsWith('Profile') && section.keys.Default === '1');

  return marked?.keys.Path ?? null;
}
