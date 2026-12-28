import { MAX_STEPS, ShowAction, type ShowStep } from './show-steps';

export enum BarOp {
  Put = 'put',
  Remove = 'remove',
  Move = 'move'
}

export enum BarCommand {
  Undo = 'undo',
  Redo = 'redo',
  Comments = 'comments',
  FullScreen = 'full-screen',
  Reload = 'reload'
}

export type BarDo = { steps?: ShowStep[]; ask?: string; link?: string; command?: BarCommand };

export type BarRow = { separator: true } | (BarDo & { label: string; icon?: string; checked?: boolean });

export type BarItem = BarDo & { id: string; label?: string; icon?: string; title?: string; menu?: BarRow[] };

export type BarChange = { items: BarItem[] } | { problem: string };

export const MAX_BAR_ITEMS = 12;
export const MAX_BAR_ROWS = 20;
export const MAX_LABEL = 24;
export const MAX_ROW_LABEL = 48;
export const MAX_ASK = 600;

const FIXED = ['share', 'publish', 'full-screen'];
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const LINK_PROTOCOL = 'https:';
const NOT_STEPS: string[] = [ShowAction.Now, ShowAction.Close, ShowAction.Bar, ShowAction.Present];
const STEPS: string[] = Object.values(ShowAction).filter((action) => !NOT_STEPS.includes(action));
const COMMANDS: string[] = Object.values(BarCommand);

class Refused extends Error {}

type Raw = Record<string, unknown>;

const refuse = (problem: string): never => {
  throw new Refused(problem);
};

const rawOf = (value: unknown): Raw => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Raw) : refuse('give an object'));

function textOf(raw: Raw, key: string, max: number): string | undefined {
  const value = raw[key];
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'string' && value.trim() !== '' && value.length <= max ? value.trim() : refuse(`${key} must be text of ${max} characters at most`);
}

function iconOf(raw: Raw, icons: string[]): string | undefined {
  const icon = raw.icon;
  if (icon === undefined) {
    return undefined;
  }

  return typeof icon === 'string' && icons.includes(icon) ? icon : refuse(`no icon ${String(icon)}, use one of: ${icons.join(', ')}`);
}

function linkOf(value: unknown): string {
  const url = typeof value === 'string' && URL.canParse(value) ? new URL(value) : null;

  return url?.protocol === LINK_PROTOCOL && !url.username ? url.href : refuse('link must be a full https address');
}

function stepsOf(value: unknown): ShowStep[] {
  const steps = Array.isArray(value) ? value.map(rawOf) : [];
  const wrong = steps.find((step) => !STEPS.includes(String(step.action)));
  if (steps.length === 0 || steps.length > MAX_STEPS || wrong) {
    return refuse(`steps takes 1 to ${MAX_STEPS} steps, with one of these actions: ${STEPS.join(', ')}`);
  }

  return steps as ShowStep[];
}

const DOES: Record<keyof BarDo, (raw: Raw) => BarDo> = {
  steps: (raw) => ({ steps: stepsOf(raw.steps) }),
  ask: (raw) => ({ ask: textOf(raw, 'ask', MAX_ASK) }),
  link: (raw) => ({ link: linkOf(raw.link) }),
  command: (raw) => ({ command: COMMANDS.includes(String(raw.command)) ? (raw.command as BarCommand) : refuse(`command must be one of: ${COMMANDS.join(', ')}`) })
};

function doOf(raw: Raw): BarDo {
  const given = (Object.keys(DOES) as (keyof BarDo)[]).filter((key) => raw[key] !== undefined);

  return given.length === 1 ? DOES[given[0]](raw) : refuse('give exactly one of steps, ask, link or command');
}

const defined = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined)) as T;

function rowOf(value: unknown, icons: string[]): BarRow {
  const raw = rawOf(value);
  if (raw.separator === true) {
    return { separator: true };
  }
  const label = textOf(raw, 'label', MAX_ROW_LABEL) ?? refuse('every menu row needs a label');
  const checked = typeof raw.checked === 'boolean' ? raw.checked : undefined;

  return defined({ label, icon: iconOf(raw, icons), checked, ...doOf(raw) });
}

function menuOf(value: unknown, icons: string[]): BarRow[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BAR_ROWS) {
    return refuse(`menu takes 1 to ${MAX_BAR_ROWS} rows`);
  }

  return value.map((row) => rowOf(row, icons));
}

function itemOf(value: unknown, icons: string[]): BarItem {
  const raw = rawOf(value);
  const id = typeof raw.id === 'string' && SAFE_ID.test(raw.id) ? raw.id : refuse('id must be small letters, numbers and dashes');
  FIXED.includes(id) && refuse(`${id} is part of the bar and cannot be changed`);
  const label = textOf(raw, 'label', MAX_LABEL);
  const icon = iconOf(raw, icons);
  const title = textOf(raw, 'title', MAX_ROW_LABEL);
  !label && !icon && refuse('give an icon, a label or both');
  !label && !title && refuse('an item with only an icon needs a title');

  return defined({ id, label, icon, title, ...(raw.menu === undefined ? doOf(raw) : { menu: menuOf(raw.menu, icons) }) });
}

function indexIn(items: BarItem[], id: unknown): number {
  const at = items.findIndex((item) => item.id === id);
  if (at >= 0) {
    return at;
  }

  return refuse(FIXED.includes(String(id)) ? `${String(id)} is part of the bar and cannot be changed` : `no item ${String(id)} in the bar, there are: ${items.map((item) => item.id).join(', ') || 'none'}`);
}

function before(items: BarItem[], item: BarItem, next: unknown): BarItem[] {
  const at = next === undefined ? items.length : indexIn(items, next);

  return [...items.slice(0, at), item, ...items.slice(at)];
}

const CHANGES: Record<BarOp, (items: BarItem[], raw: Raw, icons: string[]) => BarItem[]> = {
  [BarOp.Put]: (items, raw, icons) => {
    const item = itemOf(raw.item, icons);
    const at = items.findIndex((one) => one.id === item.id);
    if (at >= 0 && raw.before === undefined) {
      return items.with(at, item);
    }
    const rest = items.filter((one) => one.id !== item.id);

    return rest.length < MAX_BAR_ITEMS ? before(rest, item, raw.before) : refuse(`the bar takes ${MAX_BAR_ITEMS} items at most`);
  },
  [BarOp.Remove]: (items, raw) => items.toSpliced(indexIn(items, raw.id), 1),
  [BarOp.Move]: (items, raw) => {
    const at = indexIn(items, raw.id);

    return raw.before === raw.id ? items : before(items.toSpliced(at, 1), items[at], raw.before);
  }
};

function attempt<T>(make: () => T): T | { problem: string } {
  try {
    return make();
  } catch (error) {
    if (error instanceof Refused) {
      return { problem: error.message };
    }
    throw error;
  }
}

export const barChanged = (items: BarItem[], change: unknown, icons: string[]): BarChange =>
  attempt(() => {
    const raw = rawOf(change);
    const make = CHANGES[raw.op as BarOp] ?? refuse(`op must be one of: ${Object.values(BarOp).join(', ')}`);

    return { items: make(items, raw, icons) };
  });

export function barOf(saved: unknown, icons: string[]): BarItem[] {
  const list: unknown[] = Array.isArray(saved) ? saved : [];

  return list.reduce<BarItem[]>((items, item) => {
    const next = barChanged(items, { op: BarOp.Put, item }, icons);

    return 'items' in next ? next.items : items;
  }, []);
}
