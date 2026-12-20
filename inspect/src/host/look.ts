import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { LiveProp } from '@feega/live-edit/live-fields';
import { ToView, type Appearance, type EditAsk, type Look, type ViewMessage } from '../messages';

export function lookOf(ask: EditAsk): Look | null {
  const scoped = ask.breakpoint !== undefined && ask.breakpoint !== ALL_SIZES;
  if (scoped || ask.theme !== undefined || ask.cls !== undefined) {
    return null;
  }

  const place = { at: ask.at, route: ask.route, state: ask.state };
  if (ask.prop === LiveProp.Text && !ask.format && ask.was !== undefined && ask.value !== undefined) {
    return { ...place, before: { text: ask.was }, after: { text: ask.value } };
  }

  if (ask.css && ask.undoCss) {
    return { ...place, before: { css: ask.undoCss }, after: { css: ask.css } };
  }

  return null;
}

export const patchOf = (look: Look, shown: Appearance): Extract<ViewMessage, { kind: ToView.Patch }> => ({ kind: ToView.Patch, at: look.at, route: look.route, state: look.state, ...shown });
