const firsts = new Map<string, string>();

export const rememberFirst = (chat: string, text: string): void => {
  firsts.set(chat, text);
};

export const firstOf = (chat: string): string | null => firsts.get(chat) ?? null;
