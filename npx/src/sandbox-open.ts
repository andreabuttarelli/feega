import { EDITOR_FIRST, OPENS_EARLY, SHARE_LIVE, SITE_SETTLED } from '../../packages/share-protocol/src/live';

type Outcome = { live: true } | { live: false; reason: string };

type Opening<Site> = { say: (line: string) => void; share: () => Promise<Outcome>; site: () => Promise<Site> };

const shareLine = (outcome: Outcome): string => (outcome.live ? SHARE_LIVE : `feega: share failed: ${outcome.reason}`);

export function sandboxOpen<Site>({ say, share, site }: Opening<Site>): { shared: Promise<void>; site: Promise<Site> } {
  say(EDITOR_FIRST);
  say(OPENS_EARLY);

  const shared = share().then((outcome) => say(shareLine(outcome)));
  const settled = site().then((result) => (say(SITE_SETTLED), result));

  return { shared, site: settled };
}
