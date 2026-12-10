import type { ImageRef, Picture } from '../host/ai/agent-session';
import { ItemKind, type Item } from '../host/ai/transcript';

export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const SCREENSHOT_MIME = 'image/png';

const MIME_BY_EXTENSION: Record<string, string> = { png: SCREENSHOT_MIME, jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const ACCEPTED_TYPES = new Set(Object.values(MIME_BY_EXTENSION));
const BASE64_BYTES_PER_CHAR = 3 / 4;
const NO_IMAGES_HINT = "This agent can't read images";

export const ACCEPT = [...ACCEPTED_TYPES].join(',');

export enum Refusal {
  TooMany = 'too-many',
  TooBig = 'too-big',
  NotImage = 'not-image',
  NoSupport = 'no-support'
}

export const REFUSALS: Record<Refusal, string> = {
  [Refusal.TooMany]: `You can attach up to ${MAX_IMAGES} images`,
  [Refusal.TooBig]: `Images can be up to ${MAX_IMAGE_BYTES / 1024 / 1024} MB each`,
  [Refusal.NotImage]: 'Only PNG, JPG, WebP and GIF images can be attached',
  [Refusal.NoSupport]: NO_IMAGES_HINT
};

export type Added = { pictures: Picture[]; refusal: Refusal | null };

const bytesOf = (data: string): number => Math.floor(data.replace(/=+$/, '').length * BASE64_BYTES_PER_CHAR);

export const mimeOfName = (name: string): string => MIME_BY_EXTENSION[name.split('.').pop()?.toLowerCase() ?? ''] ?? '';

export function addPictures(current: Picture[], incoming: Picture[], takesImages: boolean): Added {
  if (!takesImages) {
    return { pictures: current, refusal: Refusal.NoSupport };
  }

  const pictures = [...current];
  let refusal: Refusal | null = null;

  for (const picture of incoming) {
    if (!ACCEPTED_TYPES.has(picture.mimeType)) {
      refusal ??= Refusal.NotImage;
      continue;
    }

    if (bytesOf(picture.data) > MAX_IMAGE_BYTES) {
      refusal ??= Refusal.TooBig;
      continue;
    }

    if (pictures.length >= MAX_IMAGES) {
      refusal ??= Refusal.TooMany;
      continue;
    }

    pictures.push(picture);
  }

  return { pictures, refusal };
}

export const removePicture = (pictures: Picture[], at: number): Picture[] => pictures.filter((_, i) => i !== at);

export const cameraShown = (images: boolean, ready: boolean): boolean => images && ready;

export type ImageRowView = { disabled: boolean; hint: string | null };

export const imageRowView = (takesImages: boolean): ImageRowView => (takesImages ? { disabled: false, hint: null } : { disabled: true, hint: NO_IMAGES_HINT });

export function unseenImages(items: Item[], have: Record<string, Picture>, asked: Set<string>): ImageRef[] {
  const wanted = items.flatMap((item) => (item.kind === ItemKind.User ? (item.images ?? []) : []));
  const unseen = wanted.filter((ref) => !(ref.hash in have) && !asked.has(ref.hash));

  return unseen.filter((ref, at) => unseen.findIndex((other) => other.hash === ref.hash) === at);
}
