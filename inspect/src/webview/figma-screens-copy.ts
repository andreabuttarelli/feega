import { ScreenMode } from '@feega/figma-components/page-plan';
import type { PageMade } from '../host/figma-view';

export const MODE_OPTIONS = [
  { value: ScreenMode.Page, label: 'Page' },
  { value: ScreenMode.Board, label: 'Board' },
  { value: ScreenMode.Skip, label: 'Skip' }
];

export const screensTitle = (count: number) => `Screens ${count}`;

export const clashLine = (wanted: string, saved: string) => `${wanted} already exists. This one is saved as ${saved}, nothing is overwritten.`;

export const OPEN_PAGE_LABEL = 'Open the page';

export const OPEN_BOARD_LABEL = 'Open the board';

export const appliedScreensLabel = (pages: PageMade[], boards: number): string => {
  const parts = [pages.length ? (pages.length === 1 ? `1 page, ${pages[0]!.route}` : `${pages.length} pages`) : '', boards ? (boards === 1 ? '1 board' : `${boards} boards`) : ''].filter(Boolean);

  return parts.join(' and ');
};
