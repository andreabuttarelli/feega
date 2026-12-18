import { ShotOutcome, type ExternalShot } from '../host/external-shot';
import type { Viewport } from '../host/flow-record';
import type { ExternalPicture } from './flow-replay';

export const EXTERNAL_PICTURE_WAIT_MS = 60000;

const PNG_PREFIX = 'data:image/png;base64,';

const SILENT_HOST = 'The browser did not answer.';

export type ExternalAsk = { id: number; url: string; viewport: Viewport };

export function externalPictures(send: (ask: ExternalAsk) => void) {
  let last = 0;
  const waiting = new Map<number, (picture: ExternalPicture) => void>();

  const of = (viewport: Viewport) => (url: string) =>
    new Promise<ExternalPicture>((resolve) => {
      const id = ++last;
      const settle = (picture: ExternalPicture) => (clearTimeout(timer), waiting.delete(id), resolve(picture));
      const timer = setTimeout(() => settle({ error: SILENT_HOST }), EXTERNAL_PICTURE_WAIT_MS);
      waiting.set(id, settle);
      send({ id, url, viewport });
    });

  const answer = (id: number, shot: ExternalShot) => waiting.get(id)?.(shot.outcome === ShotOutcome.Picture ? { png: `${PNG_PREFIX}${shot.png}` } : { error: shot.reason });

  return { of, answer };
}
