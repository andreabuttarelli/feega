export type Drafts = Record<string, string>;

export const MAX_DRAFTS = 40;

export const draftOf = (drafts: Drafts, chat: string): string => drafts[chat] ?? '';

export const withDraft = (drafts: Drafts, chat: string, text: string): Drafts => {
  const { [chat]: _old, ...others } = drafts;
  if (!text.trim()) {
    return others;
  }

  return Object.fromEntries(Object.entries({ ...others, [chat]: text }).slice(-MAX_DRAFTS));
};

export const parseDrafts = (saved: string | null): Drafts => {
  try {
    const rows = JSON.parse(saved ?? '{}');

    return Object.fromEntries(Object.entries(rows ?? {}).filter((row): row is [string, string] => typeof row[1] === 'string'));
  } catch {
    return {};
  }
};
