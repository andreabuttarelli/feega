import type { PhoneRow, PhoneState } from '../host/phone-port';

type Live = { phase: PhoneState; link: string | undefined; phones: PhoneRow[]; onshow: () => void; onremove: (id: string) => void; onbrowsersoff: () => void; onsignin: () => void; onclose: () => void };

export function liveProps(start: Live): Live {
  const live = $state(start);

  return live;
}
