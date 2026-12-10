import { AVATAR_URL_MAX_CHARS, avatarUrlOf as shareAvatarUrlOf } from '../../../packages/share-protocol/src/visitor';

export { AVATAR_URL_MAX_CHARS };

export type NamedPerson = { firstName: string | null; lastName: string | null; name: string | null; email: string };

export const avatarUrlOf = (value: unknown): string | null => shareAvatarUrlOf(value) ?? null;

export function fullNameOf(person: Omit<NamedPerson, 'email'>): string | null {
  const chosen = [person.firstName, person.lastName].map((part) => part?.trim()).filter(Boolean).join(' ');

  return chosen || person.name?.trim() || null;
}

export const displayNameOf = (person: NamedPerson): string => fullNameOf(person) ?? person.email.split('@')[0];

export function avatarOf(sources: { uploadedUrl: string | null; providerUrl: string | null }): string | null {
  return avatarUrlOf(sources.uploadedUrl) ?? avatarUrlOf(sources.providerUrl);
}
