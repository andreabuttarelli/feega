import type { FrameSize } from './frame';

export enum FrameFlavor {
  React = 'react',
  Svelte = 'svelte',
  Vue = 'vue',
  Html = 'html'
}

export type FrameSupport = { ok: true; flavor: FrameFlavor; ext: string } | { ok: false; reason: string };

type Flavor = { ext: string; label: string; guide: string; deps: string[]; source: (size: FrameSize) => string; mismatch: (code: string) => string | null };

const HEADLINE = 'Headline';
const SUPPORTING = 'One line of supporting text';
const REACT_IMPORT = /from\s+['"]react['"]/;
const REACT_DEFAULT = /export\s+default/;
const CLASS_NAME = /className=/;
const TEMPLATE_OPEN = /<template[\s>]/;

const rootStyle = ({ w, h }: FrameSize): string =>
  `width: ${w}px; height: ${h}px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-end; gap: 24px; padding: 96px; background: var(--background, #ffffff); color: var(--foreground, #111111); font-family: var(--font-sans, inherit);`;

const markup = (size: FrameSize, indent: string): string =>
  [`<div style="${rootStyle(size)}">`, `  <h1 style="margin: 0; font-size: 120px; line-height: 1; letter-spacing: -0.04em;">${HEADLINE}</h1>`, `  <p style="margin: 0; font-size: 40px; opacity: 0.7;">${SUPPORTING}</p>`, '</div>'].map((line) => indent + line).join('\n');

const reactSource = ({ w, h }: FrameSize): string => `export default function Poster() {
  return (
    <div
      style={{
        width: ${w},
        height: ${h},
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        gap: 24,
        padding: 96,
        background: 'var(--background, #ffffff)',
        color: 'var(--foreground, #111111)',
        fontFamily: 'var(--font-sans, inherit)'
      }}
    >
      <h1 style={{ margin: 0, fontSize: 120, lineHeight: 1, letterSpacing: '-0.04em' }}>${HEADLINE}</h1>
      <p style={{ margin: 0, fontSize: 40, opacity: 0.7 }}>${SUPPORTING}</p>
    </div>
  );
}
`;

const looksReact = (code: string): boolean => REACT_DEFAULT.test(code) || REACT_IMPORT.test(code) || CLASS_NAME.test(code);

const FLAVORS: Record<FrameFlavor, Flavor> = {
  [FrameFlavor.React]: {
    ext: 'tsx',
    label: 'React',
    guide: 'a .tsx file with a default export component that renders one root element; its style={{ width: <w>, height: <h>, ... }} states the size. Inline styles, or a <frame>.module.css next to it.',
    deps: ['react', 'next', '@remix-run/react', 'react-router'],
    source: reactSource,
    mismatch: (code) => (TEMPLATE_OPEN.test(code) || !REACT_DEFAULT.test(code) ? 'This project uses React: write the frame as a component file with a default export that renders one root element.' : null)
  },
  [FrameFlavor.Svelte]: {
    ext: 'svelte',
    label: 'Svelte',
    guide: 'a .svelte file: markup with one root element whose style="width: <w>px; height: <h>px; ..." attribute states the size. A <script> or <style> block is fine. No React, no export default.',
    deps: ['svelte', '@sveltejs/kit'],
    source: (size) => `${markup(size, '')}\n`,
    mismatch: (code) => (looksReact(code) ? 'This project uses Svelte: write the frame as a .svelte file, markup with style="..." attributes on one root element, no React.' : null)
  },
  [FrameFlavor.Vue]: {
    ext: 'vue',
    label: 'Vue',
    guide: 'a .vue file: a <template> with one root element whose style="width: <w>px; height: <h>px; ..." attribute states the size. <script setup> or <style> blocks are fine. No React.',
    deps: ['vue', 'nuxt'],
    source: (size) => `<template>\n${markup(size, '  ')}\n</template>\n`,
    mismatch: (code) => (looksReact(code) || !TEMPLATE_OPEN.test(code) ? 'This project uses Vue: write the frame as a .vue file, a <template> with style="..." attributes on one root element, no React.' : null)
  },
  [FrameFlavor.Html]: {
    ext: 'html',
    label: 'HTML',
    guide: 'a .html file: plain HTML with one root element whose style="width: <w>px; height: <h>px; ..." attribute states the size. A <style> block next to it is fine. No <html>, no <body>, no framework. A picture of the folder is <img src="pictures/one.png">, the path from the project folder with no slash in front.',
    deps: [],
    source: (size) => `${markup(size, '')}\n`,
    mismatch: (code) => (looksReact(code) || TEMPLATE_OPEN.test(code) ? 'This folder has no app: write the frame as plain HTML, one root element with a style="..." attribute, no framework.' : null)
  }
};

const ORDER = [FrameFlavor.Svelte, FrameFlavor.Vue, FrameFlavor.React, FrameFlavor.Html];

const supported = (flavor: FrameFlavor): FrameSupport => ({ ok: true, flavor, ext: FLAVORS[flavor].ext });

export function supportOf(manifestText: string | null): FrameSupport {
  if (manifestText === null) {
    return supported(FrameFlavor.Html);
  }
  let deps: Record<string, unknown>;
  try {
    const manifest = JSON.parse(manifestText);
    deps = { ...manifest.dependencies, ...manifest.devDependencies };
  } catch {
    return supported(FrameFlavor.Html);
  }
  const flavor = ORDER.find((one) => FLAVORS[one].deps.some((dep) => dep in deps));

  return supported(flavor ?? FrameFlavor.Html);
}

const BUNDLED = ['next', 'react-scripts', 'gatsby'];

export function drawsFrames(manifestText: string | null): boolean {
  try {
    const { dependencies, devDependencies } = JSON.parse(manifestText ?? '{}');

    return !BUNDLED.some((one) => one in { ...dependencies, ...devDependencies });
  } catch {
    return false;
  }
}

export const flavorOfFile = (file: string): FrameFlavor => ORDER.find((one) => file.endsWith(`.${FLAVORS[one].ext}`)) ?? FrameFlavor.React;

export const extOfFlavor = (flavor: FrameFlavor): string => FLAVORS[flavor].ext;

export const labelOfFlavor = (flavor: FrameFlavor): string => FLAVORS[flavor].label;

export const guideOf = (flavor: FrameFlavor): string => FLAVORS[flavor].guide;

export const sourceOf =(flavor: FrameFlavor, size: FrameSize): string => FLAVORS[flavor].source(size);

export const mismatchOf = (flavor: FrameFlavor, code: string): string | null => FLAVORS[flavor].mismatch(code);
