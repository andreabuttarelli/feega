const SCHEME = /^https?:\/\//i;

export const importUrlOf = (text: string): string | null => {
  const typed = text.trim();
  if (!typed) {
    return null;
  }

  try {
    const url = new URL(SCHEME.test(typed) ? typed : `https://${typed}`);

    return url.hostname.includes('.') ? `${url.origin}/` : null;
  } catch {
    return null;
  }
};

export const IMPORT_URL_HINT = 'Enter the address of a Figma Sites site, e.g. https://name.figma.site';
