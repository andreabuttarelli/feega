const KINDS: { extension: string; magic: number[] }[] = [
  { extension: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
  { extension: 'jpg', magic: [0xff, 0xd8, 0xff] },
  { extension: 'gif', magic: [0x47, 0x49, 0x46, 0x38] },
  { extension: 'webp', magic: [0x52, 0x49, 0x46, 0x46] }
];

export const pictureExtension = (bytes: Uint8Array | undefined): string | null => (bytes && KINDS.find(({ magic }) => magic.every((byte, at) => bytes[at] === byte))?.extension) || null;
