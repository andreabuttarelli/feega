import { describe, expect, it } from 'vitest';
import { openStep } from '../open-command';
import { Delivery, commandOf, type Alert } from './announce';
import { Os } from './scheduler';

const alert: Alert = { title: 'Feega', body: 'developer: one line', link: 'http://localhost:5173/?proposal=abc12345' };

describe('opening a proposal link', () => {
  it.each(Object.values(Os))('goes through the shared open command on %s', (os) => {
    const [command, args] = openStep(os, alert.link);

    expect(commandOf[os][Delivery.Open](alert)).toEqual([command, ...args]);
  });
});
