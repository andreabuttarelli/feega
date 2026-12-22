export const MAX_TITLE = 200;

export function newTitle(current: string, typed: string): string | null {
  const title = typed.trim();

  return title === '' || title === current || title.length > MAX_TITLE ? null : title;
}
