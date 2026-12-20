import { createRequire } from 'node:module';
import { join } from 'node:path';
import { withHints } from './jsdoc-hints.ts';
import { astroControlsOf } from './astro-props.ts';
import { controlsOf, type PropControl } from './component-props.ts';
import { astroModule, reactModule, svelteModule, vueModule, type MountPage, type MountRequest } from './mount-page.ts';
import { NOOP, PropKind, SAMPLE_LINK, SAMPLE_TEXT, sampleStringOf } from './prop-model.ts';
import { svelteControlsOf } from './svelte-props.ts';
import { vueControlsOf } from './vue-props.ts';

export enum MountFramework {
  React = 'react',
  Vue = 'vue',
  Svelte = 'svelte',
  Astro = 'astro'
}

export type MountAdapter = {
  module: (request: MountRequest, page: MountPage) => string;
  controls: (code: string, file: string, name: string, root: string) => PropControl[] | null;
  seedsProps: boolean;
};

const projectModule = <T>(root: string, id: string): T | null => {
  try {
    return createRequire(join(root, 'package.json'))(id) as T;
  } catch {
    return null;
  }
};

export const ADAPTERS: Record<MountFramework, MountAdapter> = {
  [MountFramework.React]: { module: reactModule, controls: (code, file, name) => withHints(controlsOf(code, file, name), code), seedsProps: true },
  [MountFramework.Vue]: {
    module: vueModule,
    controls: (code, file, _name, root) => {
      const compiler = projectModule<Parameters<typeof vueControlsOf>[2]>(root, 'vue/compiler-sfc');
      return compiler && withHints(vueControlsOf(code, file, compiler), code);
    },
    seedsProps: true
  },
  [MountFramework.Svelte]: {
    module: svelteModule,
    controls: (code, _file, _name, root) => {
      const compiler = projectModule<Parameters<typeof svelteControlsOf>[1]>(root, 'svelte/compiler');
      return compiler && withHints(svelteControlsOf(code, compiler), code);
    },
    seedsProps: true
  },
  [MountFramework.Astro]: { module: astroModule, controls: (code) => withHints(astroControlsOf(code), code), seedsProps: true }
};

const BY_EXTENSION: [RegExp, MountFramework][] = [
  [/\.vue$/, MountFramework.Vue],
  [/\.svelte$/, MountFramework.Svelte],
  [/\.astro$/, MountFramework.Astro]
];

export const adapterOf = (file: string): MountAdapter => ADAPTERS[BY_EXTENSION.find(([extension]) => extension.test(file))?.[1] ?? MountFramework.React];

export function seededProps(controls: PropControl[] | null, props: Record<string, unknown>): Record<string, unknown> {
  const seeds = (controls ?? []).flatMap((control) => (control.name in props ? [] : [[control.name, seedOf(control)] as const]));
  return { ...Object.fromEntries(seeds.filter(([, value]) => value !== undefined)), ...props };
}

const SEED_COLOR = '#808080';
const SEED_FONT = 'sans-serif';
const SEED_DATE = { $date: '2026-01-01T00:00:00.000Z' };

const SEEDS: Record<PropKind, (control: PropControl) => unknown> = {
  [PropKind.Select]: ({ options }) => options?.[0],
  [PropKind.Toggle]: () => false,
  [PropKind.Number]: ({ min }) => min ?? 0,
  [PropKind.Text]: ({ name }) => sampleStringOf(name),
  [PropKind.Children]: () => SAMPLE_TEXT,
  [PropKind.Array]: () => [],
  [PropKind.Object]: () => ({}),
  [PropKind.Callback]: () => NOOP,
  [PropKind.Color]: () => SEED_COLOR,
  [PropKind.Date]: () => SEED_DATE,
  [PropKind.Image]: () => SAMPLE_LINK,
  [PropKind.Link]: () => SAMPLE_LINK,
  [PropKind.Font]: () => SEED_FONT
};

const seedOf = (control: PropControl): unknown => control.default ?? SEEDS[control.kind](control);
