const TOKEN = /<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]*>|[^<]+|</g;
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const OPENING = /^<([a-zA-Z][\w:-]*)/;
const CLOSING = /^<\/([a-zA-Z][\w:-]*)/;
const RAW_ELEMENT = /^<(script|style)\b/i;
const PRECONNECT = /^<link[^>]*rel="preconnect"/i;

const opensElement = (token: string): string | null => {
  const name = token.match(OPENING)?.[1].toLowerCase();
  if (!name || RAW_ELEMENT.test(token) || token.endsWith('/>') || VOID.has(name)) {
    return null;
  }

  return name;
};

function balanced(tokens: string[]): string[] {
  const stack: string[] = [];

  return tokens.filter((token) => {
    const opened = opensElement(token);
    if (opened) {
      stack.push(opened);
    }

    const closed = token.match(CLOSING)?.[1].toLowerCase();
    if (!closed) {
      return true;
    }

    const at = stack.lastIndexOf(closed);
    if (at < 0) {
      return false;
    }
    stack.length = at;

    return true;
  });
}

function escaped(token: string): string {
  if (PRECONNECT.test(token)) {
    return '';
  }
  if (RAW_ELEMENT.test(token)) {
    return token.replace(RAW_ELEMENT, '<$1 is:inline');
  }
  if (token.startsWith('<')) {
    return token;
  }

  return token.replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
}

export const toAstro = (html: string): string => balanced(html.match(TOKEN) ?? []).map(escaped).join('');

export const pageFileOf = (route: string): string => `src/pages/${route === '/' ? 'index' : route.slice(1)}.astro`;
