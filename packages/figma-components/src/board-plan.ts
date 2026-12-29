import { renderPage } from './emit-page';
import { Framework, indent, type Resolve } from './emit-shared';
import { importPathOf, Routing } from './page-files';
import type { FrameSource, ScreenSource } from './page-plan';
import { PageKind, type PageDoc, type PageNode } from './page-tree';
import { pascal } from './safe';
import { isScreenSize, WidthClass } from './screens';
import type { ProjectToken } from './tokens';
import type { Decl, DesignComponent } from './tree';

export type BoardFrame = { name: string; ext: string; content: string; w: number; h: number };

export type BoardComponent = { name: string; export: string; variants: { name: string; props: Record<string, string> }[] };

export type BoardPlan = { frames: BoardFrame[]; warnings: string[] };

export type BoardInput = {
  sources: ScreenSource[];
  tokens: ProjectToken[];
  framework: Framework;
  componentDir: string;
  boardDir: string;
  resolve: Resolve;
  screens: string[];
};

const FIXED_SIZE_PROPS = new Set(['width', 'max-width', 'min-height', 'height']);

const APP_STYLED_LANDMARKS = new Set(['main', 'header', 'footer', 'nav', 'section', 'article', 'aside']);

const unlandmarked = (node: PageNode): PageNode => ({ ...node, tag: APP_STYLED_LANDMARKS.has(node.tag) ? 'div' : node.tag, children: node.children.map(unlandmarked) });

const px = (value: number) => ({ literal: `${Math.round(value)}px` });

function fixedRoot(doc: PageDoc, w: number, h: number): PageDoc {
  const kept = doc.root.decls.filter(([property]) => !FIXED_SIZE_PROPS.has(property));
  const decls: Decl[] = [['width', px(w)], ['height', px(h)], ['overflow', { literal: 'hidden' }], ...kept];

  return { ...doc, root: unlandmarked({ ...doc.root, decls, media: {} }) };
}

function frameOf(screen: ScreenSource, frame: FrameSource, input: BoardInput): { frame: BoardFrame; warnings: string[] } {
  const doc = frame.doc();
  const w = Math.round(frame.width);
  const h = Math.round(frame.height);
  const fixed = fixedRoot(doc, w, h);
  const prefix = `${screen.slug}-frame`;
  const rendered = renderPage(fixed, input.framework, input.resolve, input.tokens, prefix);
  const target = { routing: Routing.Pages, framework: input.framework, routesDir: input.boardDir, componentDir: input.componentDir };
  const imports = rendered.imports.map((ref) => {
    const path = importPathOf(ref, input.boardDir, target);

    return input.framework === Framework.React && ref.named ? `import { ${ref.name} } from '${path}';` : `import ${ref.name} from '${path}';`;
  });
  const oneOfSizes = screen.frames.length > 1 || isScreenSize(frame.width, frame.height);
  const device = oneOfSizes && frame.widthClass !== WidthClass.Desktop ? ` ${frame.widthClass}` : '';
  const name = `${screen.name}${device}`;
  const content = input.framework === Framework.React ? reactFrame(name, rendered.markup, rendered.css, imports) : svelteFrame(rendered.markup, rendered.css, imports);

  return { frame: { name, ext: input.framework === Framework.React ? 'tsx' : 'svelte', content, w, h }, warnings: [...doc.warnings, ...rendered.notes] };
}

const TEMPLATE_UNSAFE = /[\\`$]/g;

const styleTag = (css: string) => '<style>{`' + css.trimEnd().replace(TEMPLATE_UNSAFE, (char) => `\\${char}`) + '`}</style>';

function reactFrame(name: string, markup: string[], css: string, imports: string[]): string {
  const [open, ...rest] = markup;
  const body = [open!, ...indent([styleTag(css)], 1), ...rest];
  const lines = [...imports, ...(imports.length ? [''] : []), `export default function ${pascal(name, 'Screen')}Frame() {`, '  return (', ...indent(body, 2), '  );', '}'];

  return `${lines.join('\n')}\n`;
}

function svelteFrame(markup: string[], css: string, imports: string[]): string {
  const script = imports.length ? ['<script lang="ts">', ...indent(imports, 1), '</script>', ''] : [];

  return `${[...script, ...markup, '', '<style>', ...indent(css.trimEnd().split('\n'), 1), '</style>'].join('\n')}\n`;
}

export function planBoard(input: BoardInput): BoardPlan {
  const results = input.sources
    .filter((screen) => input.screens.includes(screen.id))
    .flatMap((screen) => screen.frames.map((frame) => frameOf(screen, frame, input)));

  return { frames: results.map((result) => result.frame), warnings: results.flatMap((result) => result.warnings) };
}

export function componentItems(components: DesignComponent[], exportOf: (component: DesignComponent) => string | null): BoardComponent[] {
  return components.flatMap((component) => {
    const name = exportOf(component);

    return name ? [{ name: component.name, export: name, variants: component.variants.map((variant, at) => ({ name: Object.values(variant.values).join(' / ') || `Variant ${at + 1}`, props: variant.values })) }] : [];
  });
}

export const isImage = (kind: PageKind) => kind === PageKind.Image;
