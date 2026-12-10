import { describe, expect, it } from 'vitest';
import { parseDeviceForm, parseRemoveForm } from './internal-devices';

const form = (entries: Record<string, string>) => new URLSearchParams(entries);
const ID = 'a'.repeat(32);

describe('parseDeviceForm', () => {
  it('accepts a 32 hex device id and a label', () => {
    expect(parseDeviceForm(form({ device_id: ID, label: 'Andrea laptop' }))).toEqual({ ok: true, device: { deviceId: ID, label: 'Andrea laptop' } });
  });

  it('lowercases and trims', () => {
    expect(parseDeviceForm(form({ device_id: `  ${'A'.repeat(32)} `, label: ' Mac ' }))).toEqual({ ok: true, device: { deviceId: ID, label: 'Mac' } });
  });

  it('refuses an id that is not 32 hex characters', () => {
    expect(parseDeviceForm(form({ device_id: 'abc', label: 'x' }))).toEqual({ ok: false, error: 'The device id is 32 hex characters, as printed by npx feega device-id.' });
  });

  it('refuses an empty label', () => {
    expect(parseDeviceForm(form({ device_id: ID, label: '  ' }))).toEqual({ ok: false, error: 'Give the device a label.' });
  });

  it('refuses a label that is too long', () => {
    expect(parseDeviceForm(form({ device_id: ID, label: 'x'.repeat(61) }))).toEqual({ ok: false, error: 'The label is at most 60 characters.' });
  });
});

describe('parseRemoveForm', () => {
  it('reads the id to remove', () => {
    expect(parseRemoveForm(form({ device_id: ID }))).toEqual({ ok: true, deviceId: ID });
  });

  it('refuses a malformed id', () => {
    expect(parseRemoveForm(form({ device_id: "x'; drop" })).ok).toBe(false);
  });
});
