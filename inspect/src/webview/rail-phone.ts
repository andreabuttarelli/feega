import type { PhoneRow, PhoneState } from '../host/phone-port';
import { PhoneStage, phoneStageOf } from './share-panel';

export enum RailCode {
  Install = 'install',
  Wait = 'wait',
  Pair = 'pair',
  Connected = 'connected'
}

export type Pairing = { state: PhoneState; link?: string; phones: PhoneRow[] };

const BY_STAGE: Record<PhoneStage, RailCode> = {
  [PhoneStage.Hidden]: RailCode.Install,
  [PhoneStage.SignIn]: RailCode.Install,
  [PhoneStage.TurnOn]: RailCode.Install,
  [PhoneStage.Wait]: RailCode.Wait,
  [PhoneStage.Code]: RailCode.Pair
};

export function railCodeOf(pairing: Pairing | null, phonesBefore: number | null): RailCode {
  if (pairing && phonesBefore !== null && pairing.phones.length > phonesBefore) {
    return RailCode.Connected;
  }

  return BY_STAGE[phoneStageOf(pairing)];
}
