import { sizeOfPng, sizeOfWebp } from '../picture-size';

export enum PictureFault {
  Missing = 'missing',
  Empty = 'empty',
  Unreadable = 'unreadable'
}

export function pictureFault(bytes: Buffer | null): PictureFault | null {
  if (bytes === null) {
    return PictureFault.Missing;
  }
  if (bytes.length === 0) {
    return PictureFault.Empty;
  }
  const size = sizeOfPng(bytes) ?? sizeOfWebp(bytes);

  return size && size.w > 0 && size.h > 0 ? null : PictureFault.Unreadable;
}
