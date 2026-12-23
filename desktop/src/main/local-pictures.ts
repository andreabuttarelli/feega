import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { localPicturePath } from '../../../inspect/src/host/local-picture';
import type { HomeRow } from '../../../packages/home-ui/src/host';
import { PictureKind } from '../../../packages/home-ui/src/project-picture';

const MIMES = ['image/webp', 'image/jpeg'];

function pictureOf(dir: string, home: string): HomeRow['picture'] {
  for (const mime of MIMES) {
    try {
      return { url: `data:${mime};base64,${readFileSync(localPicturePath(dir, mime, home)).toString('base64')}`, kind: PictureKind.Page };
    } catch {
      continue;
    }
  }

  return undefined;
}

export const withLocalPictures = (rows: HomeRow[], home: string = homedir()): HomeRow[] =>
  rows.map((row) => {
    const picture = row.projectId || !row.dir ? undefined : pictureOf(row.dir, home);

    return picture ? { ...row, picture } : row;
  });
