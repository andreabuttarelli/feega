export type InternalDevice = { deviceId: string; label: string; addedAt: string; events: number };

type Parsed<T> = ({ ok: true } & T) | { ok: false; error: string };

const DEVICE_ID = /^[0-9a-f]{32}$/;
const MAX_LABEL = 60;

const BAD_ID = 'The device id is 32 hex characters, as printed by npx feega device-id.';
const NO_LABEL = 'Give the device a label.';
const LONG_LABEL = `The label is at most ${MAX_LABEL} characters.`;

const idOf = (form: URLSearchParams) => (form.get('device_id') ?? '').trim().toLowerCase();

export function parseDeviceForm(form: URLSearchParams): Parsed<{ device: { deviceId: string; label: string } }> {
  const deviceId = idOf(form);
  const label = (form.get('label') ?? '').trim();

  if (!DEVICE_ID.test(deviceId)) {
    return { ok: false, error: BAD_ID };
  }
  if (label === '') {
    return { ok: false, error: NO_LABEL };
  }
  if (label.length > MAX_LABEL) {
    return { ok: false, error: LONG_LABEL };
  }

  return { ok: true, device: { deviceId, label } };
}

export function parseRemoveForm(form: URLSearchParams): Parsed<{ deviceId: string }> {
  const deviceId = idOf(form);

  return DEVICE_ID.test(deviceId) ? { ok: true, deviceId } : { ok: false, error: BAD_ID };
}
