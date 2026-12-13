export type Clipboard = { readonly writeText: (text: string) => Promise<void> };

export const copyText = async (clipboard: Clipboard | undefined, text: string): Promise<boolean> => {
  if (!clipboard) {
    return false;
  }

  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
