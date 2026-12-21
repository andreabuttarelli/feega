import type { ImageRef, Picture } from '../host/ai/agent-session';
import { ItemKind, type Item } from '../host/ai/transcript';

export const SCREENSHOT_MIME = 'image/png';

const MIME_BY_EXTENSION: Record<string, string> = { png: SCREENSHOT_MIME, jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const ACCEPTED_TYPES = new Set(Object.values(MIME_BY_EXTENSION));
const BASE64_BYTES_PER_CHAR = 3 / 4;
const NO_IMAGES_HINT = "This agent can't read images";

export const ACCEPT = [...ACCEPTED_TYPES].join(',');

export const bytesOf = (data: string): number => Math.floor(data.replace(/=+$/, '').length * BASE64_BYTES_PER_CHAR);

export const mimeOfName = (name: string): string => MIME_BY_EXTENSION[name.split('.').pop()?.toLowerCase() ?? ''] ?? '';

export const removePicture = (pictures: Picture[], at: number): Picture[] => pictures.filter((_, i) => i !== at);

export const cameraShown = (images: boolean, ready: boolean): boolean => images && ready;

export type ImageRowView = { disabled: boolean; hint: string | null };

export const imageRowView = (takesImages: boolean): ImageRowView => (takesImages ? { disabled: false, hint: null } : { disabled: true, hint: NO_IMAGES_HINT });

export function unseenImages(items: Item[], have: Record<string, Picture>, asked: Set<string>): ImageRef[] {
  const wanted = items.flatMap((item) => (item.kind === ItemKind.User ? (item.images ?? []) : item.kind === ItemKind.Tool ? (item.tool.images ?? []) : []));
  const unseen = wanted.filter((ref) => !(ref.hash in have) && !asked.has(ref.hash));

  return unseen.filter((ref, at) => unseen.findIndex((other) => other.hash === ref.hash) === at);
}
