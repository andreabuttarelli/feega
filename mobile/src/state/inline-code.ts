export enum CodeLook {
  Filled,
  Plain
}

const FILLED_MAX_CHARS = 28;

export const codeLookOf = (text: string): CodeLook => (text.length <= FILLED_MAX_CHARS ? CodeLook.Filled : CodeLook.Plain);

const NO_BREAK_SPACE = '\u00A0';

export const chipTextOf = (label: string): string => `${NO_BREAK_SPACE}${label.replace(/ /g, NO_BREAK_SPACE)}${NO_BREAK_SPACE}`;
