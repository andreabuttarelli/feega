import { DeskWire, packDesk, remoteAct, type RemoteAct } from '../../desk-wire';
import type { AwayPhone } from '../peer/away-lines';
import type { Sidebar } from '../peer/desk-lines';
import type { Wire } from './phone-standing';

export type DeskSource = { now: () => Sidebar | null; act?: (ask: RemoteAct) => void };

const CHATS_SENT = 1000;

export function remoteDesk(here: () => string, source?: DeskSource) {
  const watching = new Map<AwayPhone, string>();

  const tell = (phone: AwayPhone) => {
    const desk = source?.now()?.desk;
    if (!desk) {
      return;
    }
    const message = { kind: DeskWire.State, here: here(), ...packDesk({ ...desk, chats: desk.chats.slice(0, CHATS_SENT) }) };
    const text = JSON.stringify(message);
    if (watching.get(phone) === text) {
      return;
    }
    watching.set(phone, text);
    phone.tell(message);
  };

  const says = (message: Wire, phone: AwayPhone): boolean => {
    if (message.kind === DeskWire.Watch) {
      watching.set(phone, '');
      tell(phone);

      return true;
    }
    if (message.kind !== DeskWire.Act) {
      return false;
    }
    const ask = remoteAct(message);
    ask && source?.act?.(ask);

    return true;
  };

  return {
    says,
    changed: () => watching.forEach((_, phone) => (phone.paired() ? tell(phone) : watching.delete(phone))),
    gone: (phone: AwayPhone) => void watching.delete(phone)
  };
}
