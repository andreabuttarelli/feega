import { shared, type Shared } from '@feega/properties-panel/mixed';
import type { ElementState } from '@feega/live-edit/element-state';
import type { Scope } from '@feega/live-edit/scoped-rule';
import type { ClassTarget } from '@feega/live-edit/class-rule';
import type { EditAsk, Pick as Picked } from '../messages';
import { ROWS, Section, type Row, type Styles } from './controls';
import { sourceText } from './page-bridge';

export const MULTI_ROW_NAMES = ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'color', 'fill', 'padding-x', 'padding-y'];

export type AskContext = { scope: Scope; state?: ElementState; breakpoint?: string; theme?: string; cls?: ClassTarget; route?: string };

export type Target = Pick<Picked, 'source' | 'styles' | 'rem' | 'viewport' | 'inner' | 'page'> & { selector?: string };

function previousOf(row: Row, styles: Styles): string | undefined {
  const read = row.read(styles);
  if (read === '' || read === 0) {
    return undefined;
  }

  return String(read);
}

const rowOf = (name: string) => ROWS.find((r) => r.name === name)!;

export const MULTI_SECTIONS = [Section.Typography, Section.Spacing, Section.Fill];

export const sharedValue = (row: Row, list: Styles[]): Shared<string | number> => shared(list.map((styles) => row.read(styles)));

export const commonOf = (list: Styles[]): Record<string, Shared<string | number>> => Object.fromEntries(MULTI_ROW_NAMES.map((name) => [name, sharedValue(rowOf(name), list)]));

export const kebab = (style: Record<string, string>) => Object.fromEntries(Object.entries(style).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), v]));

const appearanceBefore = (css: Styles, styles: Styles): Styles => Object.fromEntries(Object.keys(css).map((name) => [name, styles[name] ?? '']));

export function askOf(target: Target, row: Row, value: string, token: string | undefined, context: AskContext): EditAsk {
  const { prop, side, family, value: written } = row.change(value);
  const was = previousOf(row, target.styles);
  const css = kebab(row.preview(value));

  return {
    at: sourceText(target.source),
    prop,
    side,
    family,
    value: written,
    token,
    rem: target.rem,
    viewport: target.viewport,
    css,
    undoCss: appearanceBefore(css, target.styles),
    scope: context.scope,
    cls: context.cls,
    inner: target.inner,
    page: target.page,
    ...(was !== undefined ? { was } : {}),
    ...(target.selector ? { selector: target.selector } : {}),
    ...(context.route ? { route: context.route } : {}),
    state: context.state,
    breakpoint: context.breakpoint,
    theme: context.theme
  };
}

export const multiAsksOf = (targets: Target[], row: Row, value: string, token: string | undefined, context: AskContext) => targets.map((target) => askOf(target, row, value, token, context));
