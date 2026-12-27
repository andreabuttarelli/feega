export enum EditorShotId {
  Overview = 'overview',
  Selected = 'selected',
  Changes = 'changes',
  LayersMenu = 'layers-menu',
  Responsive = 'tablet',
  React = 'react',
  Vue = 'vue',
  Nuxt = 'nuxt',
  SvelteKit = 'sveltekit'
}

export type ShotFile = { readonly src: string; readonly width: number; readonly height: number };

export type EditorShot = ShotFile & { readonly alt: string };

const DIR = '/img/editor';
const DESKTOP = { width: 1440, height: 900 } as const;

const file = (name: string, width: number, height: number): ShotFile => ({ src: `${DIR}/${name}.webp`, width, height });
const full = (name: string): ShotFile => file(name, DESKTOP.width, DESKTOP.height);

const frameworkShot = (id: EditorShotId, framework: string, page: string, source: string): EditorShot => ({
  ...full(id),
  alt: `Feega on a ${framework} project: the chat on the left, the Layers panel, ${page} with a heading selected, and the Properties panel showing ${source} under the selection`
});

export const EDITOR_SHOTS: Readonly<Record<EditorShotId, EditorShot>> = {
  [EditorShotId.Overview]: {
    ...full(EditorShotId.Overview),
    alt: 'Feega with the chat on the left, a release monitoring landing page in the middle with its hero button selected, the Layers panel beside it, and the Properties panel over the chat'
  },
  [EditorShotId.Selected]: {
    ...full(EditorShotId.Selected),
    alt: 'Feega on a photographer portfolio with a heading selected: size, spacing, tag and typography rows in the Properties panel, and the source file and line under the selection'
  },
  [EditorShotId.Changes]: {
    ...full(EditorShotId.Changes),
    alt: 'The Changes tab of Feega on an analytics dashboard with three heading edits, padding, letter spacing and font size, each with a before and now preview and Open, Diff and undo buttons'
  },
  [EditorShotId.LayersMenu]: {
    ...full(EditorShotId.LayersMenu),
    alt: 'Feega on an analytics dashboard with a right-click menu open on the selected heading, offering Ask agent, Copy for agent, Duplicate, Add to CMS, Add as child, Wrap with, Unwrap and Delete'
  },
  [EditorShotId.Responsive]: {
    ...full(EditorShotId.Responsive),
    alt: 'Feega showing a photographer portfolio on the canvas at desktop, 768 pixel tablet and phone widths side by side, with the chat on the left'
  },
  [EditorShotId.React]: frameworkShot(EditorShotId.React, 'React', 'a creative agency page', 'HeroBento.tsx'),
  [EditorShotId.Vue]: frameworkShot(EditorShotId.Vue, 'Vue', 'a documentation site', 'Steps.vue'),
  [EditorShotId.Nuxt]: frameworkShot(EditorShotId.Nuxt, 'Nuxt 4', 'a coffee roaster page', 'FeatureImage.vue'),
  [EditorShotId.SvelteKit]: frameworkShot(EditorShotId.SvelteKit, 'SvelteKit', 'a conference page', 'HeroMedia.svelte')
};
