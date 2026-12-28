import { useCallback, useEffect, useState } from 'react';
import { useTransport } from '../transport/context';
import type { Pictures } from '../transport/types';
import { Load } from './use-load';

export type Shots = { state: Load.Loading } | { state: Load.Ready; pictures: Pictures } | { state: Load.Failed; reason: string };

const asked = new Map<string, Promise<Pictures>>();
const complete = new Set<string>();

const isWhole = ({ before, after }: Pictures): boolean => 'uri' in before && 'uri' in after;

export const hasPictures = (id: string): boolean => complete.has(id);

export function usePictures(id: string): { shots: Shots; retry: () => void } {
  const transport = useTransport();
  const [shots, setShots] = useState<Shots>({ state: Load.Loading });
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let current = true;
    const known = asked.get(id) ?? transport.pictures(id);
    asked.set(id, known);
    setShots({ state: Load.Loading });
    known.then(
      (pictures) => {
        isWhole(pictures) ? complete.add(id) : asked.delete(id);
        current && setShots({ state: Load.Ready, pictures });
      },
      (error: Error) => {
        asked.delete(id);
        current && setShots({ state: Load.Failed, reason: error.message });
      }
    );

    return () => {
      current = false;
    };
  }, [transport, id, turn]);

  const retry = useCallback(() => setTurn((count) => count + 1), []);

  return { shots, retry };
}
