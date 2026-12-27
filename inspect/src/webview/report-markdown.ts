const PICTURE = /!\[([^\]]*)\]\(([^\s)]+)\)/g;
const PAGE_LINK = /(!?)\[([^\]]+)\]\((\/[\w/-]+)\)/g;
const WEB_OR_SCHEME = /^([a-z][a-z0-9+.-]*:|\/\/)/i;
const PUBLIC_FOLDER = /^public\//;
const CODE = /(```[\s\S]*?```|`[^`\n]+`)/g;

const pictureOf = (base: string, path: string): string => (WEB_OR_SCHEME.test(path) ? path : `${base}/${path.replace(/^\//, '').replace(PUBLIC_FOLDER, '')}`);

function plain(text: string, base: string | null): string {
  const pictured = base ? text.replace(PICTURE, (_, alt: string, path: string) => `![${alt}](${pictureOf(base, path)})`) : text;

  return pictured.replace(PAGE_LINK, (whole, bang: string, label: string, path: string) => (bang ? whole : `[${label}](feega:page${path})`));
}

export function reportText(text: string, base: string | null): string {
  return text
    .split(CODE)
    .map((part, at) => (at % 2 === 1 ? part : plain(part, base)))
    .join('');
}
