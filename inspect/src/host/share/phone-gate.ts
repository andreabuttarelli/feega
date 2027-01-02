import { isHostPublicKey } from '../../../../packages/share-protocol/src/host-proof';
import { Joined, type Device, type DeviceBook } from '../phone/device-book';
import type { Pairing } from '../phone/pairing';
import { isFreshVisit, visitProofOf, visitText } from '../../../../packages/share-protocol/src/visit-device';
import { proofText, proofValid, signedBy, type Challenges } from '../phone/proof';

export enum PhoneRefusal {
  DeviceRequired = 'device-required',
  UnknownDevice = 'unknown-device',
  BadProof = 'bad-proof',
  BadToken = 'bad-token',
  BadKey = 'bad-key'
}

export type JoinAsk = { name: unknown; publicKey: unknown };

export type JoinResult = { device: Device; kept: boolean } | { refusal: PhoneRefusal.DeviceRequired | PhoneRefusal.BadKey };

export type EnrollAsk = { token: string; name: unknown; publicKey: unknown };

export type EnrollResult = { device: Device } | { refusal: PhoneRefusal.BadToken | PhoneRefusal.BadKey };

export type PhoneGateParts = { hostId: string; book: DeviceBook; pairing: Pairing; challenges: Challenges; byAccount?: () => boolean };

const DEFAULT_NAME = 'Phone';
const NAME_LIMIT = 60;

const labelOf = (name: unknown): string => (typeof name === 'string' && name.trim() ? name.trim().slice(0, NAME_LIMIT) : DEFAULT_NAME);

export class PhoneGate {
  private enrolments: ((device: Device) => void)[] = [];

  constructor(private parts: PhoneGateParts) {}

  onJoined(handle: (device: Device) => void): void {
    this.parts.book.onAdded((device) => device.joined === Joined.Account && handle(device));
  }

  onEnrolled(handle: (device: Device) => void): void {
    this.enrolments.push(handle);
  }

  open(): string {
    return this.parts.pairing.open();
  }

  isOpen(): boolean {
    return this.parts.pairing.isOpen();
  }

  close(): void {
    this.parts.pairing.close();
  }

  devices(): Device[] {
    return this.parts.book.devices();
  }

  knows(deviceId: string): boolean {
    return this.parts.book.find(deviceId) !== null;
  }

  remove(deviceId: string): void {
    this.parts.book.revoke(deviceId);
  }

  undo(deviceId: string): void {
    this.parts.book.remove(deviceId);
  }

  join({ name, publicKey }: JoinAsk): JoinResult {
    if (!this.parts.byAccount?.()) {
      return { refusal: PhoneRefusal.DeviceRequired };
    }

    if (!isHostPublicKey(publicKey)) {
      return { refusal: PhoneRefusal.BadKey };
    }

    if (this.parts.book.isRevoked(publicKey)) {
      return { refusal: PhoneRefusal.DeviceRequired };
    }

    const known = this.parts.book.findKey(publicKey);
    const device = known ?? this.parts.book.add({ name: labelOf(name), publicKey, joined: Joined.Account });
    this.parts.book.touch(device.id);

    return { device, kept: known !== null };
  }

  vouched(claim: string, nowMs: number = Date.now()): string | null {
    const proof = visitProofOf(claim);
    const device = proof && this.parts.book.find(proof.deviceId);
    if (!proof || !device || !isFreshVisit(proof.stamp, nowMs)) {
      return null;
    }

    return signedBy(device.publicKey, proof.signature, visitText(this.parts.hostId, device.id, proof.stamp)) ? device.id : null;
  }

  onRemoved(handle: (deviceId: string) => void): () => void {
    return this.parts.book.onRemoved(handle);
  }

  enroll({ token, name, publicKey }: EnrollAsk): EnrollResult {
    if (!this.parts.pairing.redeem(token)) {
      return { refusal: PhoneRefusal.BadToken };
    }

    if (!isHostPublicKey(publicKey)) {
      return { refusal: PhoneRefusal.BadKey };
    }

    const device = this.parts.book.add({ name: labelOf(name), publicKey });
    this.parts.book.touch(device.id);
    this.enrolments.forEach((handle) => handle(device));

    return { device };
  }

  challengeFor(deviceId: string): string | null {
    return this.knows(deviceId) ? this.parts.challenges.issue(deviceId) : null;
  }

  async verify(deviceId: string, challenge: string, signature: string): Promise<boolean> {
    const device = this.parts.book.find(deviceId);
    const fresh = this.parts.challenges.consume(deviceId, challenge);
    const valid = device && fresh && (await proofValid(device.publicKey, signature, proofText(this.parts.hostId, device.id, challenge)));
    valid && this.parts.book.touch(deviceId);

    return Boolean(valid);
  }
}
