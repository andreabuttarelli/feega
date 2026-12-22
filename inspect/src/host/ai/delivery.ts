import type { AgentSession } from './agent-session';

export enum Delivery {
  Steer = 'steer',
  Interrupt = 'interrupt',
  AfterTurn = 'after-turn'
}

enum Capability {
  Steering = 'steering',
  Cancelling = 'cancelling',
  None = 'none'
}

const DELIVERY: Record<Capability, Delivery> = {
  [Capability.Steering]: Delivery.Steer,
  [Capability.Cancelling]: Delivery.Interrupt,
  [Capability.None]: Delivery.AfterTurn
};

type Abilities = Partial<Pick<AgentSession, 'steer' | 'cancel'>>;

const capabilityOf = (session: Abilities | null): Capability => {
  if (session?.steer) {
    return Capability.Steering;
  }

  return session?.cancel ? Capability.Cancelling : Capability.None;
};

export const deliveryOf = (session: Abilities | null): Delivery => DELIVERY[capabilityOf(session)];

export const reachesAtNextStep = (delivery: Delivery): boolean => delivery !== Delivery.AfterTurn;
