import type { OrgRole } from '$lib/org-roles';

export enum LimitReset {
  Daily = 'daily',
  Weekly = 'weekly',
  Monthly = 'monthly'
}

export type KeyUsage = {
  hash: string;
  limit: number | null;
  remaining: number | null;
  usage: number;
  disabled: boolean;
};

export type CreatedKey = KeyUsage & { key: string };

export type NewKey = { name: string; limit: number; limitReset: LimitReset };

export type KeyPatch = { disabled?: boolean; limit?: number };

export interface OpenRouterKeys {
  create(input: NewKey): Promise<CreatedKey>;
  read(hash: string): Promise<KeyUsage>;
  update(hash: string, patch: KeyPatch): Promise<KeyUsage>;
}

export type StoredKey = { hash: string; key: string };

export interface KeyStore {
  find(orgId: string): Promise<StoredKey | null>;
  save(orgId: string, stored: StoredKey): Promise<void>;
}

export interface RoleReader {
  roleOf(orgId: string, userId: string): Promise<OrgRole | null>;
}

export type Entitlement = { seats: number };

export interface EntitlementReader {
  of(orgId: string): Promise<Entitlement | null>;
}
