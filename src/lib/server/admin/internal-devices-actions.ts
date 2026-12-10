import { parseDeviceForm, parseRemoveForm, type InternalDevice } from '$lib/admin/internal-devices';

export type DeviceStore = {
  list: () => Promise<InternalDevice[]>;
  add: (device: { deviceId: string; label: string }) => Promise<void>;
  remove: (deviceId: string) => Promise<void>;
};

export type Outcome = { ok: true } | { ok: false; error: string };

const MISSING_TABLE_CODES = ['42P01', 'PGRST205', 'PGRST202'];
const NOT_IN_DATABASE = 'The internal devices list is not in the database yet.';

export const isMissingList = (error: unknown) => MISSING_TABLE_CODES.includes((error as { code?: string } | null)?.code ?? '');

async function guarded(change: () => Promise<void>): Promise<Outcome> {
  try {
    await change();

    return { ok: true };
  } catch (error) {
    if (!isMissingList(error)) {
      throw error;
    }

    return { ok: false, error: NOT_IN_DATABASE };
  }
}

export async function addDevice(store: DeviceStore, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseDeviceForm(form);

  return parsed.ok ? guarded(() => store.add(parsed.device)) : parsed;
}

export async function removeDevice(store: DeviceStore, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseRemoveForm(form);

  return parsed.ok ? guarded(() => store.remove(parsed.deviceId)) : parsed;
}
