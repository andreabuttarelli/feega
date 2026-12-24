import { randomBytes, timingSafeEqual } from 'node:crypto';

export const PAIRING_TTL_MS = 120_000;
export const MAX_WRONG_TOKENS = 5;
const TOKEN_BYTES = 24;

export type PairingPorts = { now: () => number; random: () => string };

export const realPorts: PairingPorts = { now: Date.now, random: () => randomBytes(TOKEN_BYTES).toString('hex') };

const LINK_TOKEN_BYTES = 12;

export const linkPorts: PairingPorts = { now: Date.now, random: () => randomBytes(LINK_TOKEN_BYTES).toString('hex') };

const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class Pairing {
  private token: { value: string; expires: number } | null = null;
  private wrong = 0;

  constructor(private ports: PairingPorts = realPorts) {}

  isOpen(): boolean {
    return this.token !== null && this.ports.now() <= this.token.expires;
  }

  open(): string {
    const value = this.ports.random();
    this.token = { value, expires: this.ports.now() + PAIRING_TTL_MS };
    this.wrong = 0;

    return value;
  }

  redeem(given: string): boolean {
    const held = this.token;
    if (!held || !this.isOpen()) {
      this.close();

      return false;
    }

    if (!same(held.value, given)) {
      this.wrong += 1;
      this.wrong >= MAX_WRONG_TOKENS && this.close();

      return false;
    }

    this.close();

    return true;
  }

  close(): void {
    this.token = null;
  }
}
