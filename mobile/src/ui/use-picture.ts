import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { downloadPictureBytes } from '../cloud/pictures';
import { useTransport } from '../transport/context';
import type { SentImage } from '../transport/types';
import { cachedPicture, forgetPicture, rememberPicture } from './picture-cache';
import { cachedPictureFile, storePictureFile } from './picture-file';

export type Shown = { uri: string } | { reason: string } | null;

export function usePicture(chat: string, image: SentImage): Shown {
  const transport = useTransport();
  const { api } = useApp();
  const rawUri = 'uri' in image ? image.uri : 'cloudId' in image ? image.uri : null;
  const direct = typeof rawUri === 'string' ? rawUri : null;
  const [shown, setShown] = useState<Shown>(direct !== null ? { uri: direct } : null);
  const hash = 'hash' in image ? image.hash : null;
  const cloudId = 'cloudId' in image ? image.cloudId : null;
  const cloudMime = 'cloudId' in image ? image.mimeType : null;

  useEffect(() => {
    if (direct !== null) {
      setShown({ uri: direct });

      return;
    }

    if (hash === null && cloudId === null) {
      return;
    }

    let current = true;
    const key = cloudId !== null ? `cloud:${cloudId}` : hash!;
    const asked =
      cachedPicture(key) ??
      (cloudId !== null
        ? (async () => {
            const client = api();
            if (!client) {
              throw new Error("That picture couldn't be opened.");
            }
            const stored = cloudMime !== null ? cachedPictureFile(cloudId, cloudMime) : null;
            if (stored !== null) {
              return { uri: stored };
            }
            const picture = await downloadPictureBytes(client, cloudId);
            const uri = await storePictureFile(cloudId, picture.mimeType, picture.bytes);

            return { uri };
          })()
        : transport.image(chat, image as { hash: string; mimeType: string }));
    rememberPicture(key, asked);
    setShown(null);
    asked.then(
      (picture) => current && setShown(picture),
      (error: Error) => {
        forgetPicture(key);
        current && setShown({ reason: error.message });
      }
    );

    return () => {
      current = false;
    };
  }, [transport, api, chat, hash, cloudId, cloudMime, direct]);

  return shown;
}
