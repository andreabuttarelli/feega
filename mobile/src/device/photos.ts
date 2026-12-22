import * as Clipboard from 'expo-clipboard';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { CAMERA_DENIED, NOTHING_TO_PASTE, PICTURE_TOO_BIG, Source, cameraFailure, type Photo } from '../state/photos';
import { STEPS, photoBudget } from '../state/photo-fit';
import { SEALED_PLAIN_LIMIT } from '../transport/socket-link';
import type { SendPicture } from '../transport/types';

const KEPT_EDGE = 1600;
const KEPT_QUALITY = 0.8;
const JPEG = 'image/jpeg';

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

const fromCamera = async (): Promise<Photo[]> => {
  try {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) {
      throw new Error(CAMERA_DENIED);
    }

    const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], exif: false });

    return shot.canceled ? [] : await preparedAll(shot.assets.map((asset) => asset.uri));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    throw new Error(message === CAMERA_DENIED ? message : cameraFailure(message));
  }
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

export const TAKE: Record<Source, (room: number) => Promise<Photo[]>> = {
  [Source.Library]: fromLibrary,
  [Source.Camera]: fromCamera,
  [Source.Clipboard]: fromClipboard
};

const fitted = async (photo: Photo, budget: number): Promise<SendPicture> => {
  for (const step of STEPS) {
    const { base64 } = await shrunk(photo.uri, step.edge, step.quality, true);
    if (base64 && base64.length <= budget) {
      return { mimeType: JPEG, data: base64 };
    }
  }

  throw new Error(PICTURE_TOO_BIG);
};

export async function fitPhotos(photos: Photo[], restBytes: number): Promise<SendPicture[]> {
  const budget = photoBudget(SEALED_PLAIN_LIMIT, restBytes, photos.length);
  const pictures: SendPicture[] = [];
  for (const photo of photos) {
    pictures.push(await fitted(photo, budget));
  }

  return pictures;
}
