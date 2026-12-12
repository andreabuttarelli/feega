import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../node_modules/simple-icons');
const SLUGS = { chrome: 'googlechrome', safari: 'safari', firefox: 'firefox', brave: 'brave', arc: 'arc', opera: 'opera', vivaldi: 'vivaldi' };
const OWN = {
  edge: { hex: '0078D7', path: 'M12 2.5a9.5 9.5 0 1 0 8.4 13.9c-1.5 1.3-3.3 1.9-5.1 1.9-3 0-5.3-1.7-5.3-4.4 0-2.1 1.5-3.6 3.5-4.2 1.9-.6 4.2-.2 5.2.8C18.4 7 15.6 2.5 12 2.5z' },
  chromium: { hex: '1A73E8', path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z' }
};
const data = JSON.parse(readFileSync(join(root, 'data/simple-icons.json'), 'utf8'));

function svgOf(hex, path) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#${hex}" d="${path}"/></svg>`;
}

const entries = Object.entries(SLUGS).map(([browser, slug]) => {
  const icon = data.find((item) => item.slug === slug);
  const svg = readFileSync(join(root, 'icons', `${slug}.svg`), 'utf8');
  return [browser, svgOf(icon.hex, svg.match(/ d="([^"]+)"/)[1])];
});
Object.entries(OWN).forEach(([browser, { hex, path }]) => entries.push([browser, svgOf(hex, path)]));

const body = entries.map(([browser, svg]) => `  ${browser}: '${svg}'`).join(',\n');
writeFileSync(new URL('../src/host/chrome-session/browser-fallbacks.ts', import.meta.url), `export const FALLBACK_SVG: Record<'chrome' | 'safari' | 'firefox' | 'brave' | 'edge' | 'arc' | 'opera' | 'vivaldi' | 'chromium', string> = {\n${body}\n};\n`);
