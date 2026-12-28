import type { Sheet } from './css-tokens';
import { placer } from './design-system';
import { contextOf } from './unlinked-colours';
import { variantsIn, type VariantAxis } from './variant-axes';

export type UnknownVariant = { file: string; line: number; col: number; literal: string; context: string; component: string; prop: string; value: string; options: string[] };

const MARKUP_FILE = /\.(svelte|vue|astro|html|jsx|tsx)$/;
const COMPONENT_FILE = /(?:^|\/)([\w-]+)\.(?:svelte|vue|astro|jsx|tsx|ts|js)$/;
const INDEX = 'index';
const USAGE = /<([A-Z]\w*)(\s(?:[^<>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*)?>/g;
const LITERAL_PROP = /\s([\w-]+)=(?:"([^"{]*)"|'([^'{]*)')/g;

const plain = (name: string) => name.replace(/[-_]/g, '').toLowerCase();

const nameOf = (path: string): string | null => {
  const name = COMPONENT_FILE.exec(path)?.[1];

  return name === INDEX ? (path.split('/').at(-2) ?? null) : (name ?? null);
};

function axesByComponent(files: Sheet[]): Map<string, VariantAxis[]> {
  const axes = new Map<string, VariantAxis[]>();
  for (const file of files) {
    const name = nameOf(file.path);
    const found = name ? variantsIn(file.path, file.text).axes : [];
    if (name && found.length) {
      axes.set(plain(name), [...(axes.get(plain(name)) ?? []), ...found]);
    }
  }

  return axes;
}

export function unknownVariants(files: Sheet[]): UnknownVariant[] {
  const axes = axesByComponent(files);

  return files.filter((file) => MARKUP_FILE.test(file.path)).flatMap((file) => {
    const place = placer(file.text);

    return [...file.text.matchAll(USAGE)].flatMap((usage) => {
      const known = axes.get(plain(usage[1])) ?? [];
      const offset = usage.index!;

      return [...(usage[2] ?? '').matchAll(LITERAL_PROP)].flatMap((m) => {
        const value = m[2] ?? m[3];
        const options = known.filter((axis) => axis.prop === m[1]).flatMap((axis) => axis.options);
        if (!options.length || options.includes(value)) {
          return [];
        }

        return [{ file: file.path, ...place(offset), literal: `<${usage[1]} ${m[1]}="${value}">`, context: contextOf(file.text, offset), component: usage[1], prop: m[1], value, options: [...new Set(options)] }];
      });
    });
  });
}
