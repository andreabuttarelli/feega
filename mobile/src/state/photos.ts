export const MAX_PHOTOS = 5;

export enum Source {
  Library = 'library',
  Camera = 'camera',
  Clipboard = 'clipboard'
}

export const NO_IMAGES = "This agent can't read images";
export const NO_CAMERA = 'This device has no camera.';
export const CAMERA_DENIED = 'Camera access is off. Turn it on in Settings, under Feega.';
export const NOTHING_TO_PASTE = 'There is no picture to paste.';
export const PICTURE_TOO_BIG = 'That picture is too large to send. Try a smaller one.';
const FIRST_MESSAGE_FIRST = 'Send a first message, then add pictures';

export type Photo = { id: string; uri: string; width: number; height: number };

export const withPhotos = (have: Photo[], added: Photo[]): { photos: Photo[]; leftOut: number } => {
  const room = Math.max(0, MAX_PHOTOS - have.length);

  return { photos: [...have, ...added.slice(0, room)], leftOut: Math.max(0, added.length - room) };
};

export const withoutPhoto = (photos: Photo[], id: string): Photo[] => photos.filter((photo) => photo.id !== id);

export const leftOutNote = (count: number): string | null => (count === 0 ? null : `${count} ${count === 1 ? 'picture' : 'pictures'} left out: a message takes up to ${MAX_PHOTOS}.`);

export type PhotoRows = { disabled: boolean; hint: string | null };

export const photoRows = (takesImages: boolean | null): PhotoRows => {
  if (takesImages === null) {
    return { disabled: true, hint: FIRST_MESSAGE_FIRST };
  }

  return takesImages ? { disabled: false, hint: null } : { disabled: true, hint: NO_IMAGES };
};

const CAMERA_FAILURES: { match: RegExp; words: string }[] = [
  { match: /simulator|not available|unavailable/i, words: NO_CAMERA },
  { match: /permission/i, words: CAMERA_DENIED }
];

export const cameraFailure = (message: string): string => CAMERA_FAILURES.find((failure) => failure.match.test(message))?.words ?? `The camera did not open: ${message}`;
