import { ConnectionKind } from './connect';
import { OwnerRefused } from './owner-claim';
import { PairingLost } from './phone-auth';

export enum Recovery {
  Retry = 'retry',
  Repair = 'repair'
}

const RECOVERY: Record<ConnectionKind, Recovery> = {
  [ConnectionKind.Lan]: Recovery.Retry,
  [ConnectionKind.Remote]: Recovery.Retry,
  [ConnectionKind.Cloud]: Recovery.Retry,
  [ConnectionKind.Link]: Recovery.Repair,
  [ConnectionKind.Project]: Recovery.Retry
};

const FIRST_DELAY_MS = 1000;
const LAST_DELAY_MS = 5_000;

export const recoveryOf = (kind: ConnectionKind): Recovery => RECOVERY[kind];

export const retryDelay = (attempt: number): number => Math.min(FIRST_DELAY_MS * 2 ** attempt, LAST_DELAY_MS);

export enum LinkState {
  Connected = 'connected',
  Reconnecting = 'reconnecting',
  Unreachable = 'unreachable',
  Repair = 'repair'
}

const UNREACHABLE_AFTER = 3;

export const stateAfter = (failedAttempts: number): LinkState => (failedAttempts < UNREACHABLE_AFTER ? LinkState.Reconnecting : LinkState.Unreachable);

export const MAY_BE_ASLEEP = 'It may be asleep. To keep it reachable, turn on "Stay reachable from my phone" in Feega settings on the computer.';

export const STATE_LINE: Record<LinkState, string> = {
  [LinkState.Connected]: 'Connected',
  [LinkState.Reconnecting]: 'Reconnecting',
  [LinkState.Unreachable]: `Can't reach your computer. ${MAY_BE_ASLEEP}`,
  [LinkState.Repair]: 'Scan its code again'
};

export type KeeperPorts = {
  attempt: () => Promise<unknown>;
  sleep: (ms: number) => Promise<void>;
  onState: (state: LinkState, note: string) => void;
  stopped: () => boolean;
};

export class Keeper {
  constructor(private ports: KeeperPorts) {}

  async run(pauseFirstMs = 0): Promise<void> {
    pauseFirstMs && (await this.ports.sleep(pauseFirstMs));

    for (let failed = 0; !this.ports.stopped(); failed++) {
      try {
        await this.ports.attempt();
        this.ports.onState(LinkState.Connected, '');

        return;
      } catch (error) {
        if (error instanceof PairingLost || (error instanceof OwnerRefused && error.needsNewScan)) {
          this.ports.onState(LinkState.Repair, error.message);

          return;
        }

        this.ports.onState(stateAfter(failed), '');
        await this.ports.sleep(retryDelay(failed));
      }
    }
  }
}
