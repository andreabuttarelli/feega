import type { AgentSession } from './agent-session';

export enum Delivery {
  Steer = 'steer',
  AfterTurn = 'after-turn'
}

enum Capability {
  Steering = 'steering',
  None = 'none'
}

const DELIVERY: Record<Capability, Delivery> = {
  [Capability.Steering]: Delivery.Steer,
  [Capability.None]: Delivery.AfterTurn
};

const capabilityOf = (session: Pick<AgentSession, 'steer'> | null): Capability => (session?.steer ? Capability.Steering : Capability.None);

export const deliveryOf = (session: Pick<AgentSession, 'steer'> | null): Delivery => DELIVERY[capabilityOf(session)];
