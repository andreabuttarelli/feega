export const AVATAR_MAX_BYTES = 512 * 1024;

export enum AvatarFault {
  Missing = 'no_file',
  TooLarge = 'too_large',
  NotImage = 'not_image'
}

export type AvatarKind = { mime: string; ext: string };

export type AvatarRead = ({ ok: true; bytes: Uint8Array } & AvatarKind) | { ok: false; fault: AvatarFault };

const KINDS: { kind: AvatarKind; matches: (head: Uint8Array) => boolean }[] = [
  { kind: { mime: 'image/png', ext: 'png' }, matches: (head) => startsWith(head, 0, [0x89, 0x50, 0x4e, 0x47]) },
  { kind: { mime: 'image/jpeg', ext: 'jpg' }, matches: (head) => startsWith(head, 0, [0xff, 0xd8, 0xff]) },
  { kind: { mime: 'image/webp', ext: 'webp' }, matches: (head) => startsWith(head, 0, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, 8, [0x57, 0x45, 0x42, 0x50]) }
];

function startsWith(head: Uint8Array, offset: number, signature: number[]): boolean {
  return signature.every((byte, index) => head[offset + index] === byte);
}

export async function readAvatar(file: unknown): Promise<AvatarRead> {
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, fault: AvatarFault.Missing };
  }

  if (file.size > AVATAR_MAX_BYTES) {
    return { ok: false, fault: AvatarFault.TooLarge };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const found = KINDS.find((entry) => entry.matches(bytes));

  return found ? { ok: true, bytes, ...found.kind } : { ok: false, fault: AvatarFault.NotImage };
}
