import * as Clipboard from 'expo-clipboard';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { NOTHING_TO_PASTE, PICTURE_TOO_BIG, Source, type Photo } from '../state/photos';
import { STEPS, photoBudget } from '../state/photo-fit';
import { SEALED_PLAIN_LIMIT } from '../transport/socket-link';
import type { SendPicture } from '../transport/types';

const KEPT_EDGE = 1600;
const KEPT_QUALITY = 0.8;
const JPEG = 'image/jpeg';
const CLOUD_EDGE = 1568;
const CLOUD_QUALITIES = [0.8, 0.65, 0.5, 0.35, 0.25];
const CLOUD_MAX_BASE64 = 4 * 1024 * 1024 * 4 / 3;

let made = 0;

const shrunk = async (uri: string, edge: number, quality: number, base64: boolean) => {
  const rendered = await ImageManipulator.manipulate(uri, { maxWidth: edge, maxHeight: edge }).renderAsync();

  return rendered.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64 });
};

const prepared = async (uri: string): Promise<Photo> => {
  const { uri: kept, width, height } = await shrunk(uri, KEPT_EDGE, KEPT_QUALITY, false);

  return { id: `photo-${Date.now()}-${++made}`, uri: kept, width, height };
};

const preparedAll = (uris: string[]): Promise<Photo[]> => Promise.all(uris.map(prepared));

const fromLibrary = async (room: number): Promise<Photo[]> => {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: room,
    exif: false,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible
  });

  return picked.canceled ? [] : preparedAll(picked.assets.map((asset) => asset.uri));
};

const fromClipboard = async (): Promise<Photo[]> => {
  if (!(await Clipboard.hasImageAsync())) {
    throw new Error(NOTHING_TO_PASTE);
  }

  const pasted = await Clipboard.getImageAsync({ format: 'png' });
  if (!pasted) {
    throw new Error(NOTHING_TO_PASTE);
  }

  return [await prepared(pasted.data)];
};

export const TAKE: Record<Exclude<Source, Source.Camera>, (room: number) => Promise<Photo[]>> = {
  [Source.Library]: fromLibrary,
  [Source.Clipboard]: fromClipboard
};

export const fromShot = async (uri: string): Promise<Photo[]> => [await prepared(uri)];

const fitted = async (photo: Photo, budget: number): Promise<SendPicture> => {
  for (const step of STEPS) {
    const { base64 } = await shrunk(photo.uri, step.edge, step.quality, true);
    if (base64 && base64.length <= budget) {
      return { mimeType: JPEG, data: base64 };
    }
  }

  throw new Error(PICTURE_TOO_BIG);
};

export async function fitCloudPicture(photo: Photo): Promise<SendPicture> {
  if (photo.picture) {
    return photo.picture;
  }
  for (const quality of CLOUD_QUALITIES) {
    const { base64 } = await shrunk(photo.uri, CLOUD_EDGE, quality, true);
    if (base64 && base64.length <= CLOUD_MAX_BASE64) {
      return { mimeType: JPEG, data: base64 };
    }
  }

  throw new Error(PICTURE_TOO_BIG);
}

export async function fitPhotos(photos: Photo[], restBytes: number): Promise<SendPicture[]> {
  const budget = photoBudget(SEALED_PLAIN_LIMIT, restBytes, photos.length);
  const pictures: SendPicture[] = [];
  for (const photo of photos) {
    pictures.push(await fitted(photo, budget));
  }

  return pictures;
}
