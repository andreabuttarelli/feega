import { describe, expect, it } from 'vitest';
import { passwordFrom, type Exec } from './keychain';

describe('passwordFrom', () => {
  it('asks the security tool for the service password and trims the newline', async () => {
    const calls: Array<[string, string[]]> = [];
    const exec: Exec = async (file, args) => (calls.push([file, args]), 'secret\n');

    expect(await passwordFrom(exec)('Chrome Safe Storage')).toBe('secret');
    expect(calls).toEqual([['security', ['find-generic-password', '-w', '-s', 'Chrome Safe Storage']]]);
  });

  it('answers null when the user refuses the prompt', async () => {
    const exec: Exec = async () => {
      throw new Error('User canceled the authorization');
    };

    expect(await passwordFrom(exec)('Chrome Safe Storage')).toBeNull();
  });
});
