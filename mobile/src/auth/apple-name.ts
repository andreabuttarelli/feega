export type AppleName = { givenName: string | null; familyName: string | null } | null;

export const fullNameOf = (name: AppleName): string | null => {
  const joined = [name?.givenName, name?.familyName].filter(Boolean).join(' ').trim();

  return joined || null;
};
