import type { Session, WebContents, WindowOpenHandlerResponse } from 'electron';
import { Verdict, downloadVerdict, permissionVerdict, popupVerdict } from '../../../inspect/src/page-effects';

export type Surface = { playing: (contents: WebContents | null) => boolean; editors: () => string[] };

type OpenDetails = { url: string; frameName: string; referrer: { url: string } };

const OPEN: WindowOpenHandlerResponse = { action: 'allow' };
const DENY: WindowOpenHandlerResponse = { action: 'deny' };

export function guardPages(session: Session, surface: Surface) {
  session.on('will-download', (event, _item, contents) => {
    if (downloadVerdict(surface.playing(contents)) === Verdict.Hold) {
      event.preventDefault();
    }
  });

  const verdictOf = (contents: WebContents | null, url: string) => permissionVerdict({ url, editors: surface.editors(), playing: surface.playing(contents) });

  session.setPermissionRequestHandler((contents, _permission, done, details) => done(verdictOf(contents, details.requestingUrl) === Verdict.Run));
  session.setPermissionCheckHandler((contents, _permission, origin, details) => verdictOf(contents, details.requestingUrl || origin) === Verdict.Run);

  return {
    windowOpen: (details: OpenDetails, contents: WebContents | null = null): WindowOpenHandlerResponse => {
      const verdict = popupVerdict({ referrer: details.referrer.url, frameName: details.frameName, editors: surface.editors(), playing: surface.playing(contents) });

      return verdict === Verdict.Run ? OPEN : DENY;
    }
  };
}
