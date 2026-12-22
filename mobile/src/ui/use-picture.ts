import { useEffect, useState } from 'react';
import { useTransport } from '../transport/context';
import type { SentImage } from '../transport/types';

const known = new Map<string, Promise<{ uri: string }>>();

export type Shown = { uri: string } | { reason: string } | null;

export function usePicture(chat: string, image: SentImage): Shown {
  const transport = useTransport();
  const [shown, setShown] = useState<Shown>('uri' in image ? { uri: image.uri } : null);
  const hash = 'hash' in image ? image.hash : null;
  const direct = 'uri' in image ? image.uri : null;

  useEffect(() => {
    if (direct !== null) {
      setShown({ uri: direct });

      return;
    }

    if (hash === null) {
      return;
    }

    let current = true;
    const asked = known.get(hash) ?? transport.image(chat, image as { hash: string; mimeType: string });
    known.set(hash, asked);
    setShown(null);
    asked.then(
      (picture) => current && setShown(picture),
      (error: Error) => {
        known.delete(hash);
        current && setShown({ reason: error.message });
      }
    );

    return () => {
      current = false;
    };
  }, [transport, chat, hash, direct]);

  return shown;
}
