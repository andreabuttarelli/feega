import { describe, expect, it, vi } from 'vitest';
import { addDevice, removeDevice, type DeviceStore } from './internal-devices-actions';

const ID = 'ab'.repeat(16);
const form = (entries: Record<string, string>) => new URLSearchParams(entries);

const store = (): DeviceStore => ({ list: vi.fn(), add: vi.fn().mockResolvedValue(undefined), remove: vi.fn().mockResolvedValue(undefined) });

describe('addDevice', () => {
  it('saves a valid device with its label', async () => {
    const own = store();

    expect(await addDevice(own, form({ device_id: ID, label: 'Andrea laptop' }))).toEqual({ ok: true });
    expect(own.add).toHaveBeenCalledWith({ deviceId: ID, label: 'Andrea laptop' });
  });

  it('refuses a bad id without touching the store', async () => {
    const own = store();

    expect(await addDevice(own, form({ device_id: 'nope', label: 'x' }))).toMatchObject({ ok: false });
    expect(own.add).not.toHaveBeenCalled();
  });

  it('says so when the table does not exist yet', async () => {
    const own = store();
    (own.add as ReturnType<typeof vi.fn>).mockRejectedValue({ code: '42P01' });

    expect(await addDevice(own, form({ device_id: ID, label: 'x' }))).toEqual({ ok: false, error: 'The internal devices list is not in the database yet.' });
  });

  it('lets any other failure through', async () => {
    const own = store();
    (own.add as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('down'));

    await expect(addDevice(own, form({ device_id: ID, label: 'x' }))).rejects.toThrow('down');
  });
});

describe('removeDevice', () => {
  it('removes the device by id', async () => {
    const own = store();

    expect(await removeDevice(own, form({ device_id: ID }))).toEqual({ ok: true });
    expect(own.remove).toHaveBeenCalledWith(ID);
  });

  it('refuses a bad id without touching the store', async () => {
    const own = store();

    expect(await removeDevice(own, form({ device_id: '' }))).toMatchObject({ ok: false });
    expect(own.remove).not.toHaveBeenCalled();
  });
});
