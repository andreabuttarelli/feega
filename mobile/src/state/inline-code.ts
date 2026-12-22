export enum CodeLook {
  Filled,
  Plain
}

const FILLED_MAX_CHARS = 28;

export const codeLookOf = (text: string): CodeLook => (text.length <= FILLED_MAX_CHARS ? CodeLook.Filled : CodeLook.Plain);
