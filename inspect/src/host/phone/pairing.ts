import { randomBytes } from 'node:crypto';

export const PAIRING_TTL_MS = 120_000;
const TOKEN_BYTES = 24;

export type PairingPorts = { now: () => number; random: () => string };

export const realPorts: PairingPorts = { now: Date.now, random: () => randomBytes(TOKEN_BYTES).toString('hex') };

export class Pairing {
  private enabled = false;
  private token: { value: string; expires: number } | null = null;
  private sessions = new Set<string>();

  constructor(private ports: PairingPorts = realPorts) {}

  isEnabled(): boolean {
    return this.enabled;
  }

  enable(): string {
    this.enabled = true;

    return this.issue();
  }

  issue(): string {
    const value = this.ports.random();
    this.token = { value, expires: this.ports.now() + PAIRING_TTL_MS };

    return value;
  }

  redeem(given: string): string | null {
    const held = this.token;
    if (!this.enabled || !held || held.value !== given) {
      return null;
    }

    this.token = null;
    if (this.ports.now() > held.expires) {
      return null;
    }

    const session = this.ports.random();
    this.sessions.add(session);

    return session;
  }

  admits(session: string): boolean {
    return this.enabled && this.sessions.has(session);
  }

  disable(): void {
    this.enabled = false;
    this.token = null;
    this.sessions.clear();
  }
}
