const DROPPED = [
  'button',
  'form',
  'input',
  'select',
  'textarea',
  'script',
  'style',
  'link',
  'iframe',
  'object',
  'embed',
  'dialog',
  'video',
  'audio',
  'img',
  '[data-testid="block-button"]',
  '[data-testid="block-form"]',
  '[data-testid="dashboard-controls"]',
  '[data-testid="action-note"]',
  '[data-testid="fn-approval"]',
  '[data-testid="fn-problem"]',
  '[data-testid="page-bar"]'
].join(', ');

const KEPT_ATTRIBUTE = /^(class|style|title|role|lang|aria-label|aria-hidden|aria-sort|data-[\w-]+|viewBox|d|fill|stroke|stroke-[\w]+|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|transform|opacity|preserveAspectRatio|xmlns|colspan|rowspan)$/;
const WEB_LINK = /^https?:\/\//i;
const CSS_URL = /url\s*\(|expression\s*\(|@import/i;
const STATE_PSEUDO = /::?(hover|focus|focus-visible|focus-within|active|visited|before|after|placeholder|selection|disabled|checked|first-line|first-letter|-webkit-[\w-]+)(\([^)]*\))?/g;
const ALWAYS_KEPT = /^(:root|html|body|\*)/;
const SNAPSHOT_NOTE = 'Read-only snapshot. Made with Feega.';

const escaped = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function clean(node: Element): void {
  for (const attribute of [...node.attributes]) {
    const safe = KEPT_ATTRIBUTE.test(attribute.name) && !CSS_URL.test(attribute.value);
    const link = node.tagName === 'A' && attribute.name === 'href' && WEB_LINK.test(attribute.value);
    if (!safe && !link) {
      node.removeAttribute(attribute.name);
    }
  }
  if (node.tagName === 'A') {
    node.hasAttribute('href') ? node.setAttribute('rel', 'noopener noreferrer') : node.replaceWith(...node.childNodes);
  }
}

function copyOf(root: Element): Element {
  const copy = root.cloneNode(true) as Element;
  copy.querySelectorAll(DROPPED).forEach((node) => node.remove());
  [copy, ...copy.querySelectorAll('*')].forEach(clean);

  return copy;
}

const usedBy = (selectors: string, root: Element): boolean =>
  selectors.split(',').some((one) => {
    const plain = one.replace(STATE_PSEUDO, '').trim();
    if (!plain || ALWAYS_KEPT.test(plain)) {
      return true;
    }
    try {
      return [...document.querySelectorAll(plain)].some((found) => root.contains(found) || found.contains(root));
    } catch {
      return true;
    }
  });

const KEYFRAMES_RULE = 7;
const FONT_FACE_RULE = 5;

function keptRules(rules: CSSRuleList, root: Element): string[] {
  const kept: string[] = [];

  for (const rule of rules) {
    if ('selectorText' in rule) {
      usedBy(rule.selectorText as string, root) && !CSS_URL.test(rule.cssText) && kept.push(rule.cssText);
      continue;
    }
    if (rule.type === KEYFRAMES_RULE) {
      kept.push(rule.cssText);
      continue;
    }
    const inner = 'cssRules' in rule && rule.type !== FONT_FACE_RULE ? keptRules((rule as CSSGroupingRule).cssRules, root) : [];
    inner.length && kept.push(`${rule.cssText.slice(0, rule.cssText.indexOf('{'))}{${inner.join('')}}`);
  }

  return kept;
}

function variableNames(rules: CSSRuleList, into: Set<string>): void {
  for (const rule of rules) {
    if ('selectorText' in rule) {
      const style = (rule as CSSStyleRule).style;
      [...Array(style.length).keys()].map((i) => style[i]).filter((name) => name.startsWith('--')).forEach((name) => into.add(name));
      continue;
    }
    'cssRules' in rule && variableNames((rule as CSSGroupingRule).cssRules, into);
  }
}

function variablesOf(view: Element): string {
  const names = new Set<string>();
  for (const sheet of document.styleSheets) {
    try {
      variableNames(sheet.cssRules, names);
    } catch {
      continue;
    }
  }
  const computed = getComputedStyle(view);
  const declared = [...names].map((name) => [name, computed.getPropertyValue(name).trim()]).filter(([, value]) => value && !CSS_URL.test(value));

  return `:root{${declared.map(([name, value]) => `${name}:${value}`).join(';')}}`;
}

function stylesOf(root: Element): string {
  const sheets = [...document.styleSheets].flatMap((sheet) => {
    try {
      return keptRules(sheet.cssRules, root);
    } catch {
      return [];
    }
  });

  return [variablesOf(root), ...sheets].join('\n');
}

const rootAttributes = (node: Element): string =>
  [...node.attributes]
    .filter((attribute) => /^(class|style|data-[\w-]+)$/.test(attribute.name) && !CSS_URL.test(attribute.value))
    .map((attribute) => ` ${attribute.name}="${escaped(attribute.value)}"`)
    .join('');

export function snapshotOf(view: Element, title: string, takenAt: Date): string {
  const page = copyOf(view);
  const colours = getComputedStyle(document.body);
  const base = `body{margin:0;min-height:100vh;background:${colours.backgroundColor};color:${colours.color};font-family:${colours.fontFamily}}.dash{height:auto;overflow:visible}.feega-snapshot{max-width:780px;margin:0 auto;padding:0 32px 32px;font-size:12px;opacity:.6}`;

  return `<!doctype html><html lang="en"${rootAttributes(document.documentElement)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escaped(title)}</title><style>${stylesOf(view).replaceAll("</", "<\\/")}\n${base}</style></head><body${rootAttributes(document.body)}>${page.outerHTML}<p class="feega-snapshot">${SNAPSHOT_NOTE} ${takenAt.toISOString().slice(0, 10)}</p></body></html>`;
}
