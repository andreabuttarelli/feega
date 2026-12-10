import { ShareState } from '../messages';
import type { AccountView } from './visitor-account';

enum Runtime {
  Relay = 'relay',
  Live = 'live',
  Cloud = 'cloud'
}

export type RuntimeBadge = { label: string; colour: string; tip: string };

type Facts = { inCloud: boolean; account: AccountView; share: { state: ShareState; visitors: unknown[] } | null };

type Context = { host?: string; people: number };

const FALLBACK_HOST = "the host's device";

const peopleLabel = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`;

const BADGES: Record<Runtime, { label: string; colour: string; tip: (context: Context) => string }> = {
  [Runtime.Relay]: { label: 'Relaying', colour: 'var(--ui-orange)', tip: ({ host }) => `Relaying the app from ${host ? `${host}'s device` : FALLBACK_HOST}` },
  [Runtime.Live]: { label: 'Live', colour: 'var(--ui-orange)', tip: ({ people }) => `Sharing this app live · ${peopleLabel(people)}` },
  [Runtime.Cloud]: { label: 'Web runtime', colour: 'var(--ui-accent)', tip: () => 'Running in your browser (Feega Cloud)' }
};

const runtimeOf = ({ inCloud, account, share }: Facts): Runtime | null => {
  if (account.visitor) {
    return Runtime.Relay;
  }
  if (inCloud) {
    return Runtime.Cloud;
  }
  return share?.state === ShareState.Live ? Runtime.Live : null;
};

export function runtimeBadgeOf(facts: Facts): RuntimeBadge | null {
  const runtime = runtimeOf(facts);
  if (!runtime) {
    return null;
  }
  const { label, colour, tip } = BADGES[runtime];

  return { label, colour, tip: tip({ host: facts.account.visitor?.host, people: facts.share?.visitors.length ?? 0 }) };
}
