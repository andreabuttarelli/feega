import type { Page } from 'playwright';

export type Frame = { t: number; mark: string; there: boolean; id: number; top: number; height: number; opacity: number; hidden: number; scroll: number; panel: string; asking: boolean; swapped: number };

type Recorder = { frames: Frame[]; mark: string };

type Recorded = Window & { sheetFrames: Recorder };

export const recordSheet = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const SHEET = '[data-testid="phone-element"]';
    const recorder: Recorder = { frames: [], mark: 'start' };
    (window as unknown as Recorded).sheetFrames = recorder;
    const ids = new WeakMap<Element, number>();
    let known = 0;
    let swapped = 0;
    let watched: Element | null = null;
    const observer = new MutationObserver((records) => {
      swapped += records.reduce((sum, record) => sum + [...record.addedNodes, ...record.removedNodes].filter((node) => node.nodeType === Node.ELEMENT_NODE).length, 0);
    });
    const idOf = (el: Element): number => {
      ids.has(el) || ids.set(el, ++known);

      return ids.get(el)!;
    };
    const unseen = (el: Element): boolean => {
      const style = getComputedStyle(el);

      return style.visibility === 'hidden' || Number(style.opacity) < 1;
    };
    const sample = () => {
      const sheet = document.querySelector(SHEET);
      if (sheet && sheet !== watched) {
        observer.disconnect();
        observer.observe(sheet, { childList: true, subtree: true });
        watched = sheet;
      }
      const box = sheet?.getBoundingClientRect();
      const body = sheet?.querySelector('.body') ?? null;
      const parts = sheet ? [...sheet.querySelectorAll('.title-row, .tiles, .control, .label, .chips, .ask, .grip')] : [];
      recorder.frames.push({
        t: Math.round(performance.now()),
        mark: recorder.mark,
        there: sheet !== null,
        id: sheet ? idOf(sheet) : 0,
        top: Math.round(box?.top ?? 0),
        height: Math.round(box?.height ?? 0),
        opacity: sheet ? Number(getComputedStyle(sheet).opacity) : 0,
        hidden: parts.filter(unseen).length,
        scroll: Math.round(body?.scrollTop ?? 0),
        panel: sheet?.querySelector('.back')?.textContent?.trim() ?? '',
        asking: Boolean(sheet?.querySelector('[data-testid="phone-asking"]')),
        swapped
      });
      swapped = 0;
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

export const markSheet = (page: Page, mark: string): Promise<void> => page.evaluate((name) => void ((window as unknown as Recorded).sheetFrames.mark = name), mark);

export const framesOf = (page: Page): Promise<Frame[]> => page.evaluate(() => (window as unknown as Recorded).sheetFrames.frames);

export type Motion = { mark: string; frames: number; gone: number; mounts: number; hidden: number; tops: number; travel: number; heights: number[]; scrollLost: number; panels: string[]; swapped: number };

export function motionOf(frames: Frame[], mark: string): Motion {
  const from = frames.findIndex((frame) => frame.mark === mark);
  const own = frames.filter((frame) => frame.mark === mark);
  const before = from > 0 ? [frames[from - 1]] : [];
  const seen = [...before, ...own];
  const pairs = seen.slice(1).map((frame, at) => [seen[at], frame] as const);
  const tops = own.filter((frame) => frame.there).map((frame) => frame.top);

  return {
    mark,
    frames: own.length,
    gone: own.filter((frame) => !frame.there).length,
    mounts: pairs.filter(([was, now]) => now.there && now.id !== was.id).length,
    hidden: own.filter((frame) => frame.hidden > 0 || (frame.there && frame.opacity < 1)).length,
    tops: pairs.filter(([was, now]) => was.there && now.there && was.top !== now.top).length,
    travel: tops.length > 0 ? Math.max(...tops) - Math.min(...tops) : 0,
    heights: [...new Set(own.filter((frame) => frame.there).map((frame) => frame.height))],
    scrollLost: pairs.filter(([was, now]) => was.there && now.there && was.panel === now.panel && now.scroll < was.scroll - 1).length,
    panels: [...new Set(own.map((frame) => frame.panel))],
    swapped: own.reduce((sum, frame) => sum + frame.swapped, 0)
  };
}
