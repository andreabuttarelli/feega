const SCRIPT_LENGTH = 4;
const REGION_LENGTH = 2;

const part = (text: string, index: number) => {
  if (index === 0) {
    return text.toLowerCase();
  }
  if (text.length === SCRIPT_LENGTH) {
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }

  return text.length === REGION_LENGTH ? text.toUpperCase() : text;
};

export const localeLabel = (code: string): string => code.split(/[-_]/).map(part).join('-');
