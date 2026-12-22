import type { Item } from '../../../packages/boards/src/model';

export const insideFrameOf = (key: string): HTMLIFrameElement | null => [...document.querySelectorAll<HTMLElement>('[data-testid=board-canvas] [data-key]')].find((el) => el.getAttribute('data-key') === key)?.querySelector('iframe') ?? null;

export const exportScaleFit = (item: Pick<Item, 'w' | 'h'>, scale: number): { width: number; height: number } => ({ width: item.w * scale, height: item.h * scale });
