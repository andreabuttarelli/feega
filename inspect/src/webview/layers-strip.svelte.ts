import type { Pick, Source } from '../messages';

const KEY = 'feega.layers.strip.v1';
const OPEN = 'open';

const remembered = (): boolean => {
  try {
    return localStorage.getItem(KEY) === OPEN;
  } catch {
    return false;
  }
};

const remember = (open: boolean) => {
  try {
    open ? localStorage.setItem(KEY, OPEN) : localStorage.removeItem(KEY);
  } catch {
    return;
  }
};

export const strip = $state({ open: remembered() });

export const showStrip = (open: boolean) => {
  strip.open = open;
  remember(open);
};

export const toggleStrip = () => showStrip(!strip.open);

export enum AddTab {
  Yours = 'yours',
  Library = 'library'
}

export const add = $state({ open: false, tab: AddTab.Yours });

export const showAdd = (open: boolean) => {
  add.open = open;
};

export const where =$state<{ pick: Pick | null; onselect: (source: Source) => void }>({ pick: null, onselect: () => undefined });
