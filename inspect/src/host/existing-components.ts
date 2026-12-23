import { posix } from 'node:path';
import { Framework } from '@feega/figma-components/import-plan';
import type { ExistingComponent, ExistingProp } from '@feega/figma-components/match';
import { importPath } from '@feega/figma-components/safe';
import { componentNames } from './usages';

export type ExistingEntry = ExistingComponent & { file: string };

type Row = { name: string; file: string };

type Deps = { rows: Row[]; read: (path: string) => Promise<string>; directory: string; framework: Framework; libAlias: boolean };

const OPTIONS = /\b([a-z][A-Za-z0-9]*)\??:\s*((?:'[^'\n]*'|"[^"\n]*")(?:\s*\|\s*(?:'[^'\n]*'|"[^"\n]*"))*)/g;
const PLAIN = /\b([a-z][A-Za-z0-9]*)\??:\s*(?:string|boolean|number|ReactNode|React\.ReactNode|Snippet)\b/g;
const QUOTED = /'([^'\n]*)'|"([^"\n]*)"/g;
const COMPONENT_FILE = /\.(tsx|jsx|svelte)$/;
const SOURCE_SUFFIX = /\.(tsx|jsx)$/;
const LIB_PREFIX = 'src/lib/';
const ALIAS = '$lib/';
const DEFAULT_NAME = 'default';

export function declaredProps(text: string): ExistingProp[] {
  const props = new Map<string, ExistingProp>();
  for (const [, key, union] of text.matchAll(OPTIONS)) {
    props.set(key!, { key: key!, options: [...union!.matchAll(QUOTED)].map((quoted) => quoted[1] ?? quoted[2] ?? '') });
  }
  for (const [, key] of text.matchAll(PLAIN)) {
    props.has(key!) || props.set(key!, { key: key! });
  }

  return [...props.values()];
}

function specOf(file: string, directory: string, libAlias: boolean): string | null {
  if (libAlias && file.startsWith(LIB_PREFIX)) {
    return importPath(`${ALIAS}${file.slice(LIB_PREFIX.length)}`);
  }
  const bare = file.replace(SOURCE_SUFFIX, '');
  const relative = posix.relative(directory, bare);

  return importPath(relative.startsWith('.') ? relative : `./${relative}`);
}

export async function existingOf({ rows, read, directory, framework, libAlias }: Deps): Promise<ExistingEntry[]> {
  const candidates = rows.filter(({ file }) => COMPONENT_FILE.test(file) && !file.startsWith(`${directory}/`));
  const found = await Promise.all(
    candidates.map(async ({ name, file }): Promise<ExistingEntry | null> => {
      const path = specOf(file, directory, libAlias);
      if (!path) {
        return null;
      }
      const text = await read(file);
      const named = framework === Framework.React && (componentNames(file, text)?.has(name) ?? false) && name !== DEFAULT_NAME;
      const props = declaredProps(text);

      return { file, name, path, named, ...(props.length && { props }) };
    })
  );

  return found.filter((entry): entry is ExistingEntry => entry !== null);
}
