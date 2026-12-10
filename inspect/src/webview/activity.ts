import { ToHost, type HostMessage } from '../messages';

export const ACTIVITY_SIGNAL = 'feega:activity';
export const ACTIVITY_THROTTLE_MS = 10_000;

const WORK: ReadonlySet<string> = new Set([ToHost.Edit, ToHost.Selected, ToHost.View]);

type Deps = { post: (signal: string) => void; now: () => number };

export function activityAnnouncer({ post, now }: Deps): (message: HostMessage) => void {
  let last = -Infinity;

  return (message) => {
    const at = now();
    if (!WORK.has(message.kind) || at - last < ACTIVITY_THROTTLE_MS) {
      return;
    }

    last = at;
    post(ACTIVITY_SIGNAL);
  };
}
