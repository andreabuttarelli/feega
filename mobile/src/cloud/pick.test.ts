import { describe, expect, it } from 'vitest';
import { Decision } from './apps';
import { afterList, afterSheet } from './pick';

const web = { app: 'web', name: 'web', framework: 'SvelteKit' };
const landing = { app: 'landing', name: 'landing', framework: 'Next.js' };

function ports() {
  const seen: string[] = [];

  return { seen, enter: (app?: string) => void seen.push(`enter ${app ?? '-'}`), ask: () => void seen.push('ask') };
}

describe('what a tap on a Cloud project does with the app list', () => {
  it('enters the editor at once when there is nothing to choose', () => {
    const p = ports();
    afterList({ kind: Decision.Open }, p);

    expect(p.seen).toEqual(['enter -']);
  });

  it('only asks when there are several, entering nothing', () => {
    const p = ports();
    afterList({ kind: Decision.Ask, apps: [web, landing], last: null }, p);

    expect(p.seen).toEqual(['ask']);
  });

  it('enters with the app that was picked', () => {
    const p = ports();
    afterSheet('web', p);

    expect(p.seen).toEqual(['enter web']);
  });

  it('starts and enters nothing when the sheet is closed', () => {
    const p = ports();
    afterSheet(null, p);

    expect(p.seen).toEqual([]);
  });
});
