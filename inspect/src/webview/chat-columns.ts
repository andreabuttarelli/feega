export const MAX_COLUMNS = 3;

export type Columns = { slugs: string[]; focus: string };

export function openColumn(slugs: string[], slug: string, cap = MAX_COLUMNS): Columns {
  if (slugs.includes(slug)) {
    return { slugs, focus: slug };
  }

  return { slugs: [...slugs, slug].slice(-cap), focus: slug };
}

export const closeColumn = (slugs: string[], slug: string): string[] => slugs.filter((one) => one !== slug);
