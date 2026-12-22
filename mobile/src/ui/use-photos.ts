import { useCallback, useRef, useState } from 'react';
import { TAKE } from '../device/photos';
import { MAX_PHOTOS, leftOutNote, withPhotos, withoutPhoto, type Photo, type Source } from '../state/photos';

export type Photos = {
  photos: Photo[];
  preparing: number;
  notice: string | null;
  add: (source: Source) => Promise<void>;
  remove: (id: string) => void;
  set: (photos: Photo[]) => void;
  tell: (notice: string | null) => void;
};

export function usePhotos(): Photos {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const held = useRef<Photo[]>([]);

  const keep = useCallback((next: Photo[]) => {
    held.current = next;
    setPhotos(next);
  }, []);

  const add = useCallback(
    async (source: Source) => {
      setNotice(null);
      const room = MAX_PHOTOS - held.current.length;
      if (room <= 0) {
        setNotice(leftOutNote(1));

        return;
      }

      setPreparing((count) => count + 1);
      try {
        const got = await TAKE[source](room);
        const { photos: next, leftOut } = withPhotos(held.current, got);
        keep(next);
        setNotice(leftOutNote(leftOut));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : String(error));
      } finally {
        setPreparing((count) => count - 1);
      }
    },
    [keep]
  );

  const remove = useCallback((id: string) => keep(withoutPhoto(held.current, id)), [keep]);

  return { photos, preparing, notice, add, remove, set: keep, tell: setNotice };
}
