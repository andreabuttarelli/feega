import type { HomeHost } from './host';

export const GUTTER = 14;

const INSET_VAR = '--titlebar-inset';

export const applyChrome = (style: Pick<CSSStyleDeclaration, 'setProperty'>, { titlebarInset }: Pick<HomeHost, 'titlebarInset'>) => style.setProperty(INSET_VAR, `${titlebarInset}px`);
