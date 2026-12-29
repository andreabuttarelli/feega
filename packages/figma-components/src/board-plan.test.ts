import { describe, expect, it } from 'vitest';
import { sizeOfFrameSource, headingOfFrameSource } from '@feega/boards/frame';
import { mismatchOf, FrameFlavor } from '@feega/boards/frame-flavor';
import { Styling } from './emit-style';
import { studioScreens } from './fixtures-screens';
import { Framework, planImport } from './import-plan';
import { planBoard } from './board-plan';
import { PageKind, type PageNode } from './page-tree';
import { WidthClass } from './screens';
import { figmaScreens } from './page-plan';
import { screensOf } from './screens';

const file = studioScreens((text, style) => ({ w: text.length * (style.fontSize ?? 14) * 0.55, h: style.lineHeightPx ?? 20 }));
const home = screensOf(file)[0]!;

const board = (framework: Framework) => {
  const directory = framework === Framework.React ? 'src/components/figma' : 'src/lib/components/figma';
  const imported = planImport({ file, tokens: [], existing: [], links: {}, framework, styling: Styling.ScopedCss, directory });
  const nameOf = (name: string) => name.replace(/\s/g, '');
  const refs = new Map(imported.matches.map((match) => [match.component.id, { name: nameOf(match.component.name), path: framework === Framework.React ? `./${nameOf(match.component.name)}` : `./${nameOf(match.component.name)}.svelte`, named: framework === Framework.React }]));

  return planBoard({ sources: figmaScreens(file, {}, {}), tokens: [], framework, componentDir: directory, boardDir: '.feega/boards/home', resolve: (id) => refs.get(id), screens: [home.id] });
};

describe('a Figma frame as a board frame', () => {
  it.each([[Framework.React, FrameFlavor.React], [Framework.Svelte, FrameFlavor.Svelte]])('%s: has the frame size, a heading and imports the real components', (framework, flavor) => {
    const { frames } = board(framework);
    const [desktop, phone] = frames;

    expect(frames.map((frame) => frame.name)).toEqual(['Home', 'Home phone']);
    expect(sizeOfFrameSource(desktop!.content)).toEqual({ w: 1440, h: desktop!.h });
    expect(sizeOfFrameSource(phone!.content)).toEqual({ w: 390, h: phone!.h });
    expect(headingOfFrameSource(desktop!.content)).toBe('Design in your codebase');
    expect(desktop!.content).toMatch(/import .*Button.* from '\.\.\/\.\.\/\.\.\/src\/(lib\/)?components\/figma\/Button/);
    expect(mismatchOf(flavor, desktop!.content)).toBeNull();
  });
});

describe('a board frame inside an app with global element styles', () => {
  const screen = (): PageNode => ({ kind: PageKind.Box, tag: 'main', name: 'main', key: 'a', decls: [], media: {}, children: [{ kind: PageKind.Box, tag: 'header', name: 'header', key: 'b', decls: [], media: {}, children: [] }] });
  const source = { id: 's', name: 'Home', slug: 'home', frames: [{ width: 800, height: 600, widthClass: WidthClass.Desktop, doc: () => ({ name: 'Home', slug: 'home', classes: [], root: screen(), warnings: [] }) }] };

  it.each([Framework.React, Framework.Svelte])('%s: uses no landmark tag the app may style', (framework) => {
    const { frames } = planBoard({ sources: [source], tokens: [], framework, componentDir: 'c', boardDir: '.feega/boards/home', resolve: () => undefined, screens: ['s'] });

    expect(frames[0]!.content).toContain('<div');
    expect(frames[0]!.content).not.toMatch(/<\/?(main|header|footer|nav|section|article|aside)\b/);
  });
});

