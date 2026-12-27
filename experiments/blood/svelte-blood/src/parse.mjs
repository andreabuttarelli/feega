import { parse } from 'svelte/compiler';
import fs from 'node:fs';

export function parseSvelte(file) {
  const code = fs.readFileSync(file, 'utf8');
  const ast = parse(code, { modern: true, filename: file });
  return { code, ast, script: ast.instance?.content.body ?? [], module: ast.module?.content.body ?? [] };
}
/** Statements of a .ts file, parsed by wrapping it in a script tag. */
export function parseTs(file) {
  const code = '<script lang="ts">' + fs.readFileSync(file, 'utf8').replace(/<\/script/g, '<\\/script') + '</script>';
  try { return parse(code, { modern: true }).instance?.content.body ?? []; } catch { return []; }
}
export const lineOf = (code, pos) => code.slice(0, pos ?? 0).split('\n').length;
export const unwrap = (n) => {
  while (n && ['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'ParenthesizedExpression', 'ChainExpression'].includes(n.type)) n = n.expression;
  return n;
};
export function walk(n, fn) {
  if (!n || typeof n.type !== 'string') return;
  fn(n);
  for (const v of Object.values(n)) Array.isArray(v) ? v.forEach((c) => walk(c, fn)) : v && typeof v === 'object' && walk(v, fn);
}
