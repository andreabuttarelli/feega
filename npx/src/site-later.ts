import { ToHost } from '../../inspect/src/messages';
import type { Transport } from '../../inspect/src/host/platform';
import { SITE_ENV, Site } from '../../inspect/src/host/peer/site';

export const siteWanted = (env: NodeJS.ProcessEnv): Site => (env[SITE_ENV] === Site.Later ? Site.Later : Site.Now);

export function pageAsked(wired: Transport): { transport: Transport; page: Promise<void> } {
  let asked: () => void = () => undefined;
  const page = new Promise<void>((resolve) => (asked = resolve));
  const transport: Transport = {
    send: (message) => wired.send(message),
    receive: (handle) =>
      wired.receive((message) => {
        message.kind === ToHost.Ready && asked();
        handle(message);
      })
  };

  return { transport, page };
}
