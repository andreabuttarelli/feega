import type { SendPicture } from '../transport/types';
import type { Context } from './context';
import type { Photo } from './photos';

let made = 0;

const asPhoto = (picture: SendPicture): Photo => ({
  id: `taken-${++made}`,
  uri: `data:${picture.mimeType};base64,${picture.data}`,
  width: 0,
  height: 0,
  picture
});

export const takenPhotos = (photos: Photo[], held?: readonly SendPicture[]): { sent: readonly (Photo | SendPicture)[]; left: Photo[] } =>
  held?.length ? { sent: [...held], left: photos } : { sent: [...photos], left: [] };

export const restorePhotos = (sent: readonly (Photo | SendPicture)[], current: Photo[]): Photo[] => [
  ...sent.map((one) => ('data' in one ? asPhoto(one) : one)),
  ...current
];

export const restoreChips = (sent: Context[], current: Context[]): Context[] => [...sent, ...current];

export const restoreText = (sent: string, current: string): string => (current ? `${sent}\n${current}` : sent);

export const restoreDeclined = (
  consenting: string | null,
  pictures: readonly SendPicture[] | null,
  draft: string,
  photos: Photo[]
): { text: string; photos: Photo[] } => ({
  text: consenting === null ? draft : restoreText(consenting, draft),
  photos: restorePhotos(pictures ?? [], photos)
});
