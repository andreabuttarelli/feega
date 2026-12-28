import type { Item } from '../../../packages/boards/src/model';

export const insideFrameOf = (key: string): HTMLIFrameElement | null => [...document.querySelectorAll<HTMLElement>('[data-testid=board-canvas] [data-key]')].find((el) => el.getAttribute('data-key') === key)?.querySelector('iframe') ?? null;

export const exportScaleFit = (item: Pick<Item, 'w' | 'h'>, scale: number): { width: number; height: number } => ({ width: item.w * scale, height: item.h * scale });

export const loadedFrame = (frame: HTMLIFrameElement): boolean => {
  try {
    void frame.contentWindow?.location.href;

    return false;
  } catch {
    return true;
  }
};

type Patience = { tries: number; gapMs: number };

export async function whenLoaded(find: () => HTMLIFrameElement | null, { tries, gapMs }: Patience): Promise<HTMLIFrameElement | null> {
  for (let turn = 0; turn < tries; turn++) {
    const frame = find();
    if (frame && loadedFrame(frame)) {
      return frame;
    }
    await new Promise((done) => setTimeout(done, gapMs));
  }

  return null;
}
