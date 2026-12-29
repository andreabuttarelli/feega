import { describe, expect, it } from 'vitest';
import { SettingKey, groupedSettings } from './settings';

const keys = (hidden?: SettingKey[]) => groupedSettings(hidden).flatMap((group) => group.rows.map((row) => row.key));

describe('the rows of the settings menu', () => {
  it('leaves out a hidden row and nothing else', () => {
    expect(keys([SettingKey.ConnectDevices])).toEqual(keys().filter((key) => key !== SettingKey.ConnectDevices));
    expect(keys()).toContain(SettingKey.ConnectDevices);
  });
});
