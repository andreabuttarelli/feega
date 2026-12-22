import { describe, expect, it } from 'vitest';
import { chargeAndStop } from './charge-and-stop';

describe('charging the machines in the cron', () => {
  it('does nothing and reports nothing when charging is off', async () => {
    expect(await chargeAndStop({} as never, null)).toBeNull();
  });
});
