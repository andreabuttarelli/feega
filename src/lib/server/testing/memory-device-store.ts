import { Claim, type DeviceStore } from '../cli-device';

type Row = { deviceHash: string; userCode: string; expiresAt: number; sealed?: string };

export function memoryDeviceStore(): DeviceStore & { rows: Row[] } {
  const rows: Row[] = [];

  return {
    rows,
    insert: async (row) => (rows.some((r) => r.userCode === row.userCode) ? false : (rows.push({ ...row }), true)),
    lookup: async (userCode) => rows.find((r) => r.userCode === userCode) ?? null,
    approve: async (userCode, sealed) => {
      const row = rows.find((r) => r.userCode === userCode);
      if (row) {
        row.sealed = sealed;
      }
      return Boolean(row);
    },
    claim: async (deviceHash, now) => {
      const row = rows.find((r) => r.deviceHash === deviceHash);
      if (!row) {
        return { claim: Claim.Unknown };
      }
      if (row.expiresAt < now) {
        return { claim: Claim.Expired };
      }
      if (!row.sealed) {
        return { claim: Claim.Pending };
      }
      rows.splice(rows.indexOf(row), 1);
      return { claim: Claim.Approved, sealed: row.sealed };
    }
  };
}

