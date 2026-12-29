export const HEAD_FILES = ['index.html', 'src/app.html', 'app.html', 'src/app/layout.tsx', 'src/app/layout.jsx', 'app/layout.tsx', 'app/layout.jsx'];
const LINK = /<link\b[^>{}]*?\/?>/gi;
const KEPT_REL = /\brel=["'](?:stylesheet|preconnect|preload|dns-prefetch)["']/i;
const STYLE = /<style\b[^>{}]*>(?!\s*\{)[\s\S]*?<\/style>/gi;
const STYLE_LANG = /\blang=/i;
const SVELTEKIT_ASSETS = /%sveltekit\.assets%/g;
const PLACEHOLDER = /%[\w.]+%/;

export function headTagsOf(source: string): string[] {
  const text = source.replace(SVELTEKIT_ASSETS, '');
  const links = (text.match(LINK) ?? []).filter((tag) => KEPT_REL.test(tag) && !PLACEHOLDER.test(tag));
  const styles = (text.match(STYLE) ?? []).filter((tag) => !STYLE_LANG.test(tag.slice(0, tag.indexOf('>'))));

  return [...links, ...styles];
}
