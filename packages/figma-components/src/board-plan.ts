import { renderPage } from './emit-page';
import { Framework, indent, type Resolve } from './emit-shared';
import type { FigmaFile, VariableNames } from './figma-file';
import type { ImageUrls } from './images';
import { importPathOf, Routing } from './page-files';
import { readScreen } from './page-read';
import { PageKind, type PageDoc } from './page-tree';
import { pascal } from './safe';
import { WidthClass, screensOf, type Screen } from './screens';
import type { ProjectToken } from './tokens';
import type { Decl, DesignComponent } from './tree';

export type BoardFrame = { name: string; ext: string; content: string; w: number; h: number };

export type BoardComponent = { name: string; export: string; variants: { name: string; props: Record<string, string> }[] };

export type BoardPlan = { frames: BoardFrame[]; warnings: string[] };

export type BoardInput = {
  file: FigmaFile;
  variables: VariableNames;
  images: ImageUrls;
  tokens: ProjectToken[];
  framework: Framework;
  componentDir: string;
  boardDir: string;
  resolve: Resolve;
  screens: string[];
};

const FIXED_SIZE_PROPS = new Set(['width', 'max-width', 'min-height', 'height']);

const px = (value: number) => ({ literal: `${Math.round(value)}px` });

function fixedRoot(doc: PageDoc, w: number, h: number): PageDoc {
  const kept = doc.root.decls.filter(([property]) => !FIXED_SIZE_PROPS.has(property));
  const decls: Decl[] = [['width', px(w)], ['height', px(h)], ['overflow', { literal: 'hidden' }], ...kept];

  return { ...doc, root: { ...doc.root, decls, media: {} } };
}

function frameOf(screen: Screen, frame: Screen['frames'][number], input: BoardInput): { frame: BoardFrame; warnings: string[] } {
  const doc = readScreen(input.file, { ...screen, frames: [frame] }, input.variables, input.images);
  const box = frame.node.absoluteBoundingBox!;
  const w = Math.round(box.width);
  const h = Math.round(box.height);
  const fixed = fixedRoot(doc, w, h);
  const prefix = `${screen.slug}-frame`;
  const rendered = renderPage(fixed, input.framework, input.resolve, input.tokens, prefix);
  const target = { routing: Routing.Pages, framework: input.framework, routesDir: input.boardDir, componentDir: input.componentDir };
  const imports = rendered.imports.map((ref) => {
    const path = importPathOf(ref, input.boardDir, target);

    return input.framework === Framework.React && ref.named ? `import { ${ref.name} } from '${path}';` : `import ${ref.name} from '${path}';`;
  });
  const name = `${screen.name}${frame.widthClass === WidthClass.Desktop ? '' : ` ${frame.widthClass}`}`;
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
  const results = screensOf(input.file)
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
