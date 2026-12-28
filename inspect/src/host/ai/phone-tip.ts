import { IPHONE_APP_LINK } from '../../../../packages/share-protocol/src/phone-link';
import { PhoneState, type PhonePort } from '../phone-port';

export enum PhonePairing {
  Paired = 'paired',
  None = 'none',
  Unknown = 'unknown'
}

export type PhoneTipDeps = {
  localPaired: () => boolean;
  phone?: Pick<PhonePort, 'list'>;
  cloudDevices?: () => Promise<unknown[]>;
  timeoutMs?: number;
};

const CLOUD_TIMEOUT_MS = 2000;

const UNKNOWN_STATES: readonly PhoneState[] = [PhoneState.SignIn, PhoneState.Unavailable];

export const PHONE_TIP = `Phone: the user has no Feega mobile app paired. When it naturally helps (for example a long task or a decision they can approve away from their desk), you may mention the Feega mobile app once in this chat (iPhone TestFlight: ${IPHONE_APP_LINK}; Android is coming soon). Skip it if memory says not to suggest it; if they ask not to be told again, save that preference to shared memory with feega_memory.`;

export const phoneTipOf = (state: PhonePairing): string | null => (state === PhonePairing.None ? PHONE_TIP : null);

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    timer.unref?.();
    work.then(
      (value) => (clearTimeout(timer), resolve(value)),
      () => (clearTimeout(timer), resolve(null))
    );
  });
}

export async function phonePairing(deps: PhoneTipDeps): Promise<PhonePairing> {
  let local: boolean;
  try {
    local = deps.localPaired();
  } catch {
    return PhonePairing.Unknown;
  }

  if (local) {
    return PhonePairing.Paired;
  }

  if (deps.phone) {
    try {
      const view = await deps.phone.list();
      if (view.phones.length > 0) {
        return PhonePairing.Paired;
      }

      if (UNKNOWN_STATES.includes(view.state)) {
        return PhonePairing.Unknown;
      }
    } catch {
      return PhonePairing.Unknown;
    }
  }

  if (!deps.cloudDevices) {
    return PhonePairing.Unknown;
  }

  const devices = await withTimeout(Promise.resolve().then(() => deps.cloudDevices!()), deps.timeoutMs ?? CLOUD_TIMEOUT_MS);
  if (!Array.isArray(devices)) {
    return PhonePairing.Unknown;
  }

  return devices.length > 0 ? PhonePairing.Paired : PhonePairing.None;
}

export const phoneTip = async (deps: PhoneTipDeps): Promise<string | null> => phoneTipOf(await phonePairing(deps));
