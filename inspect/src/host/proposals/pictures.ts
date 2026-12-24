import { ToView } from '../../messages';
import type { Rendered } from '../share/host-answers';
import type { Proposal } from './proposal';

export enum PictureSide {
  Before = 'before',
  After = 'after'
}

export const MAX_PICTURE_BYTES = 640 * 1024;

const PICTURE_KIND = ToView.ProposalPicture;
const GONE = 'The proposal is gone.';
const NO_PAGE = 'This proposal changes data, not a page.';
const NO_APP = 'The app is not running on the computer.';
const TOO_BIG = 'The picture is too big to send.';
const NOT_LOADED = 'The page did not finish loading in time.';
export const LOAD_DEADLINE_MS = 8000;
const MAX_SHOTS = 4;

export type PictureMessage = { kind: ToView.ProposalPicture; id: string; side: PictureSide; png?: string; reason?: string };

export type PictureDeps = {
  ready: () => Promise<Proposal[]>;
  beforeUrl: () => string | null;
  afterUrl: (variant: string) => Promise<string | null>;
  render: (base: string, route: string) => Promise<Rendered>;
};

const fitsOneFrame = (png: string): boolean => Buffer.byteLength(png, 'base64') <= MAX_PICTURE_BYTES;

const messageOf = (id: string, side: PictureSide, picture: Rendered | { error: string }): PictureMessage => {
  if ('error' in picture) {
    return { kind: PICTURE_KIND, id, side, reason: picture.error };
  }

  return fitsOneFrame(picture.png) ? { kind: PICTURE_KIND, id, side, png: picture.png } : { kind: PICTURE_KIND, id, side, reason: TOO_BIG };
};

const sameFrame = (a: Rendered, b: Rendered): boolean => 'png' in a && 'png' in b && a.png === b.png;

const failure = (error: string): Rendered => ({ error });

const afterDeadline = (ms: number): Promise<Rendered> => new Promise((resolve) => setTimeout(() => resolve(failure(NOT_LOADED)), ms));

export function proposalPictures(deps: PictureDeps) {
  const settled = async (base: string, route: string): Promise<Rendered> => {
    let last = await deps.render(base, route);

    for (let shots = 1; 'png' in last && shots < MAX_SHOTS; shots++) {
      const next = await deps.render(base, route);
      if (sameFrame(last, next)) {
        return next;
      }
      last = next;
    }

    return 'png' in last ? failure(NOT_LOADED) : last;
  };

  const shoot = async (proposal: Proposal, side: PictureSide): Promise<PictureMessage> => {
    const base = side === PictureSide.Before ? deps.beforeUrl() : await deps.afterUrl(proposal.variant);
    if (!base) {
      return messageOf(proposal.id, side, failure(NO_APP));
    }

    return messageOf(proposal.id, side, await Promise.race([settled(base, proposal.route), afterDeadline(LOAD_DEADLINE_MS)]));
  };

  return async (id: string, send: (message: PictureMessage) => void): Promise<void> => {
    const found = (await deps.ready()).find((one) => one.id === id);
    const sides = Object.values(PictureSide);

    if (!found || found.data) {
      sides.forEach((side) => send(messageOf(id, side, { error: found ? NO_PAGE : GONE })));

      return;
    }

    await Promise.all(sides.map(async (side) => send(await shoot(found, side))));
  };
}
