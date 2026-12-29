import { ItemKind } from '../../../packages/boards/src/model';
import { base64Of, base64OfDataUrl, bytesOfBase64, bytesOfText, shaOfBytes } from './blob-sha';

export type Contents = {
  keepText: (text: string) => string;
  keepPicture: (dataUrl: string) => string | null;
  textOf: (sha: string) => string | null;
  pictureOf: (sha: string) => string | null;
  packed: (sha: string) => string | null;
  learn: (kind: ItemKind, sha: string, content: string) => void;
};

export function contentsStore(): Contents {
  const texts = new Map<string, string>();
  const pictures = new Map<string, string>();

  const store: Contents = {
    keepText(text) {
      const sha = shaOfBytes(bytesOfText(text));
      texts.set(sha, text);

      return sha;
    },
    keepPicture(dataUrl) {
      const base64 = base64OfDataUrl(dataUrl);
      if (!base64) {
        return null;
      }
      const sha = shaOfBytes(bytesOfBase64(base64));
      pictures.set(sha, dataUrl);

      return sha;
    },
    textOf: (sha) => texts.get(sha) ?? null,
    pictureOf: (sha) => pictures.get(sha) ?? null,
    packed(sha) {
      const text = texts.get(sha);
      if (text !== undefined) {
        return base64Of(bytesOfText(text));
      }

      return base64OfDataUrl(pictures.get(sha) ?? '');
    },
    learn: (kind, sha, content) => void (kind === ItemKind.Image ? pictures : texts).set(sha, content)
  };

  return store;
}
