import type { VariantRow } from '../../host/page-variants';
import type { Source } from './source';
import { Mode } from './stage-fit';

export enum Tone {
  Primary = 'primary',
  Quiet = 'quiet'
}

export type BeforeAfterAction = { label: string; tone: Tone; run: () => void };

export type BeforeAfter = { from: Source; to: Source; route: string; title: string; width?: number; scroll?: number; actions?: BeforeAfterAction[] };

export const beforeAfter = $state<{ shown: BeforeAfter | null }>({ shown: null });

export const appPages = $state<{ url: string; route: string; variants: VariantRow[] }>({ url: '', route: '/', variants: [] });

export const TITLE_ID = 'before-after-title';

const MODE_KEY = 'feega.before-after.mode';

export const lastMode = (): Mode => (localStorage.getItem(MODE_KEY) === Mode.Slide ? Mode.Slide : Mode.Side);

export const keepMode = (mode: Mode) => localStorage.setItem(MODE_KEY, mode);

export function pagesAre(url: string, route: string, variants: VariantRow[]) {
  const ofVariant = (address: string) => variants.some((row) => row.url === address);
  const known = ofVariant(appPages.url) ? '' : appPages.url;

  appPages.url = ofVariant(url) ? known : url;
  appPages.route = route;
  appPages.variants = variants;
}

export function openBeforeAfter(shown: BeforeAfter) {
  beforeAfter.shown = shown;
}

export function closeBeforeAfter() {
  beforeAfter.shown = null;
}
