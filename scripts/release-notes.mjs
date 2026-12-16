import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const CHANGELOG_DIR = 'src/lib/content/changelog/';
const QUOTED = /(["'`])((?:\\.|(?!\1).)*)\1/g;

export function noteLine(source) {
  const title = source.match(/title:\s*(["'`])((?:\\.|(?!\1).)*)\1/)[2];
  const list = source.match(/items:\s*\[([\s\S]*?)\]/)?.[1] ?? '';
  const items = [...list.matchAll(QUOTED)].map((m) => m[2]);

  if (!items.length) {
    return `- **${title}**`;
  }

  return `- **${title}**: ${items.join('. ')}`;
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function notesBetween(from, to) {
  const added = git('diff', '--name-only', '--diff-filter=A', from, to, '--', CHANGELOG_DIR)
    .split('\n')
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

  return added.map((f) => noteLine(git('show', `${to}:${f}`))).join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, to] = process.argv.slice(2);
  process.stdout.write(`${notesBetween(from, to)}\n`);
}
