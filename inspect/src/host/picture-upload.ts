export const MIN_GAP_MS = 5 * 60_000;

export type PicturePayload = { data: string; mime: string; kind: string; hash: string };

export enum PictureOutcome {
  Uploaded = 'uploaded',
  Local = 'local',
  TooSoon = 'too_soon',
  Same = 'same',
  Failed = 'failed'
}

export type UploaderDeps = {
  projectId: () => string | null;
  signedIn: () => Promise<boolean>;
  upload: (id: string, picture: PicturePayload) => Promise<unknown>;
  saveLocal: (picture: PicturePayload) => Promise<unknown>;
  now: () => number;
};

export function pictureUploader({ projectId, signedIn, upload, saveLocal, now }: UploaderDeps) {
  let sentAt: number | null = null;
  let lastHash: string | null = null;

  return async (picture: PicturePayload): Promise<PictureOutcome> => {
    const id = projectId();
    if (!id || !(await signedIn())) {
      await saveLocal(picture).catch(() => undefined);

      return PictureOutcome.Local;
    }
    if (picture.hash === lastHash) {
      return PictureOutcome.Same;
    }
    if (sentAt !== null && now() - sentAt < MIN_GAP_MS) {
      return PictureOutcome.TooSoon;
    }

    sentAt = now();
    try {
      await upload(id, picture);
    } catch {
      return PictureOutcome.Failed;
    }
    lastHash = picture.hash;

    return PictureOutcome.Uploaded;
  };
}
