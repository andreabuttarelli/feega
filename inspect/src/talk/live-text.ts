export type LiveText = { text: string; final: boolean };

export const NO_LIVE_TEXT: LiveText = { text: '', final: false };

export function mergeLive(current: LiveText, update: LiveText): LiveText {
  if (current.final && !update.final) {
    return current;
  }

  return update;
}
