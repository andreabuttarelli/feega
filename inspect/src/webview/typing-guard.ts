import { typingIn } from './selection-keys';

export const BLUR_GRACE_MS = 300;

type Press = { target: { tagName: string; isContentEditable?: boolean } | null; pickerOpen: boolean; modified: boolean };

export function typingGuard(now: () => number = Date.now) {
  let blurredAt = -Infinity;

  return {
    blurred: () => {
      blurredAt = now();
    },
    blocks: ({ target, pickerOpen, modified }: Press): boolean => typingIn(target) || pickerOpen || (!modified && now() - blurredAt < BLUR_GRACE_MS)
  };
}
