const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const INLINE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)|!\[([^\]]*)\]\(([^)\s]*)\)|\[([^\]]*)\]\(([^)\s]*)\)|\*\*([^*][\s\S]*?)\*\*|__([^_][\s\S]*?)__|\*([^*\s][^*]*?)\*|(?<![\w])_([^_\s][^_]*?)_(?![\w])/g;
const LIST_LINE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const INDENT = 2;
const ELEMENT = 1;
const TEXT = 3;

const escape = (text: string): string => text.replace(/[&<>"]/g, (char) => ESCAPES[char]);

function inlineHtml(text: string): string {
  let out = '';
  let from = 0;

  for (const found of text.matchAll(INLINE)) {
    out += escape(text.slice(from, found.index));
    from = found.index + found[0].length;

    if (found[2] !== undefined) {
      out += `<code>${escape(found[2])}</code>`;
    } else if (found[4] !== undefined) {
      out += `<img src="${escape(found[4])}" alt="${escape(found[3])}">`;
    } else if (found[6] !== undefined) {
      out += `<a href="${escape(found[6])}">${inlineHtml(found[5])}</a>`;
    } else if (found[7] !== undefined || found[8] !== undefined) {
      out += `<strong>${inlineHtml(found[7] ?? found[8])}</strong>`;
    } else {
      out += `<em>${inlineHtml(found[9] ?? found[10])}</em>`;
    }
  }

  return out + escape(text.slice(from));
}

export function htmlOf(markdown: string): string {
  return markdown.split('\n').map((line) => inlineHtml(line.replace(/ {2}$/, ''))).join('<br>');
}

type Mark = (inner: string, node: Element) => string;

const MARKS: Record<string, Mark> = {
  STRONG: (inner) => `**${inner}**`,
  B: (inner) => `**${inner}**`,
  EM: (inner) => `*${inner}*`,
  I: (inner) => `*${inner}*`,
  CODE: (inner) => `\`${inner}\``,
  A: (inner, node) => `[${inner}](${node.getAttribute('href') ?? ''})`,
  IMG: (_, node) => `![${node.getAttribute('alt') ?? ''}](${node.getAttribute('src') ?? ''})`,
  BR: () => '\n'
};

const BLOCKS = new Set(['DIV', 'P']);

function walk(node: Node): string {
  if (node.nodeType === TEXT) {
    return (node.textContent ?? '').replace(/ /g, ' ');
  }
  if (node.nodeType !== ELEMENT) {
    return '';
  }
  const element = node as Element;
  const inner = [...element.childNodes].map(walk).join('');
  const mark = MARKS[element.tagName];
  if (mark) {
    return inner === '' && element.tagName !== 'IMG' && element.tagName !== 'BR' ? '' : mark(inner, element);
  }

  return BLOCKS.has(element.tagName) ? `\n${inner}` : inner;
}

export function markdownOf(root: Element): string {
  return walk(root).replace(/^\n/, '').replace(/\n+$/, '').replace(/\n{2,}/g, '\n');
}

type Item = { depth: number; ordered: boolean; text: string };

export function listHtmlOf(markdown: string): string {
  const items: Item[] = markdown.split('\n').flatMap((line) => {
    const found = LIST_LINE.exec(line);

    return found ? [{ depth: Math.floor(found[1].length / INDENT), ordered: /\d/.test(found[2]), text: found[3] }] : [];
  });

  let html = '';
  const open: string[] = [];
  items.forEach((item, at) => {
    const tag = item.ordered ? 'ol' : 'ul';
    while (open.length <= item.depth) {
      html += `<${tag}>`;
      open.push(tag);
    }
    while (open.length > item.depth + 1) {
      html += `</li></${open.pop()}>`;
    }
    html += `${at > 0 && open.length === (items[at - 1].depth + 1) && !html.endsWith(`<${tag}>`) ? '</li>' : ''}<li>${inlineHtml(item.text)}`;
  });
  while (open.length > 0) {
    html += `</li></${open.pop()}>`;
  }

  return html;
}

function listLines(list: Element, depth: number): string[] {
  const ordered = list.tagName === 'OL';

  return [...list.children].flatMap((item, at) => {
    const nested = [...item.children].filter((child) => child.tagName === 'UL' || child.tagName === 'OL');
    const own = [...item.childNodes].filter((child) => !nested.includes(child as Element)).map(walk).join('').trim();
    const marker = ordered ? `${at + 1}.` : '-';

    return [`${' '.repeat(depth * INDENT)}${marker} ${own}`, ...nested.flatMap((child) => listLines(child, depth + 1))];
  });
}

export function listMarkdownOf(root: Element): string {
  const list = root.querySelector('ul, ol');

  return list ? listLines(list, 0).join('\n') : '';
}
