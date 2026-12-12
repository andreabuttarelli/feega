import type { SheetRule } from '@feega/plugin-api/protocol';

const OWN_STYLES = /\.(svelte|vue|astro|html)$/;
const CLOSE = '</style>';
const HEAD_CLOSE = /\n[ \t]*<\/head>/;
const TRAILING_LINES = /\n*$/;

export const ownsStyles = (file: string) => OWN_STYLES.test(file);

const block = (sheet: SheetRule) => `<style>\n${sheet.css}${CLOSE}`;

export function withComponentRules(source: string, sheet: SheetRule): string {
  if (source.includes(sheet.marker)) {
    return source;
  }

  const close = source.lastIndexOf(CLOSE);
  if (close >= 0) {
    return `${source.slice(0, close).replace(TRAILING_LINES, '\n')}\n${sheet.css}${source.slice(close)}`;
  }

  const head = source.match(HEAD_CLOSE);
  if (head?.index !== undefined) {
    return `${source.slice(0, head.index)}\n${block(sheet)}${source.slice(head.index)}`;
  }

  return `${source.replace(TRAILING_LINES, '\n')}\n${block(sheet)}\n`;
}
