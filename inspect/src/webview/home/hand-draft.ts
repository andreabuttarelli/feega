const KEY = 'draft';
const FRAGMENT = '#';

export const withDraft = (address: string, text: string | undefined): string => {
  if (!text) {
    return address;
  }

  const part = `${KEY}=${encodeURIComponent(text)}`;

  return address.includes(FRAGMENT) ? `${address}&${part}` : `${address}${FRAGMENT}${part}`;
};

export const draftOfHash = (hash: string): string | null => {
  const found = new URLSearchParams(hash.replace(FRAGMENT, '')).get(KEY);

  return found === null || found === '' ? null : found;
};
