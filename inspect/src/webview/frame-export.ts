export const DESKTOP_PICTURE_LIMIT_MS = 50_000;

export enum ExportEnd {
  Saved,
  Cancelled,
  Failed
}

export type Exported = { end: ExportEnd.Saved; file: string; revealable: boolean } | { end: ExportEnd.Cancelled } | { end: ExportEnd.Failed; reason: string };

export type Kept = { file: string | null; saved: string | null };

export type ExportSteps = {
  name: string;
  picture: () => Promise<string | null>;
  keep: (png: string) => Promise<Kept | null>;
  choose: ((name: string, png: string) => Promise<string | null>) | null;
};

const NO_PICTURE = 'Feega could not take a picture of this frame.';
const NOT_SAVED = 'Feega could not save the file.';

const orNull = <T>(work: () => Promise<T>): Promise<T | null> => Promise.resolve().then(work).catch(() => null);

export function withinMs<T>(ms: number, work: Promise<T | null>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), ms)));

  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export async function framePicture(desktop: (() => Promise<string | null>) | null, fallback: () => Promise<string | null>, limitMs: number = DESKTOP_PICTURE_LIMIT_MS): Promise<string | null> {
  const first = desktop ? await withinMs(limitMs, orNull(desktop)) : null;

  return first ?? (await orNull(fallback));
}

export async function exportPicture({ name, picture, keep, choose }: ExportSteps): Promise<Exported> {
  const png = await orNull(picture);
  if (!png) {
    return { end: ExportEnd.Failed, reason: NO_PICTURE };
  }
  const kept = await orNull(() => keep(png));
  if (!kept) {
    return { end: ExportEnd.Failed, reason: NOT_SAVED };
  }
  if (!choose) {
    const file = kept.saved ?? kept.file;

    return file ? { end: ExportEnd.Saved, file, revealable: false } : { end: ExportEnd.Failed, reason: NOT_SAVED };
  }
  const chosen = await orNull(() => choose(name, png));

  return chosen ? { end: ExportEnd.Saved, file: chosen, revealable: true } : { end: ExportEnd.Cancelled };
}
