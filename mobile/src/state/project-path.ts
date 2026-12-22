const MACOS_ALIAS = '/private';

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const relativeTo = (cwd: string | undefined, text: string): string => {
  if (!cwd) {
    return text;
  }

  const root = cwd.replace(/\/$/, '');
  const inside = new RegExp(`(^|[\\s'"\`(])(?:${escaped(MACOS_ALIAS)})?${escaped(root)}/`, 'g');

  return text.replace(inside, '$1');
};
