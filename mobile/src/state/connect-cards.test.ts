import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../transport/types';
import { cardsOf, isDrawing, rowsOf } from './connect-cards';

const gmail = [{ label: 'Gmail', toolkit: 'gmail' }];
const task: Item = { kind: ItemKind.User, text: 'set up mail', origin: 'feega', connect: gmail };
const reply: Item = { kind: ItemKind.Agent, text: 'Connect Gmail' };

describe('connect cards on the phone, placed as on the computer', () => {
  it('sits under the task until the agent answers, then under the answer', () => {
    expect([...cardsOf([task]).keys()]).toEqual([task]);
    expect([...cardsOf([task, reply])]).toEqual([[reply, gmail]]);
  });
});

const app = (slug: string, connected: boolean, logo: string | null = null) => ({ slug, name: slug.toUpperCase(), logo, connected });

describe('the rows of a connect card', () => {
  const asked = [{ label: 'Gmail', toolkit: 'gmail' }];

  it('takes name, logo and state from the team apps', () => {
    expect(rowsOf(asked, [app('gmail', true, 'https://x/g.png')])).toEqual([{ toolkit: 'gmail', name: 'GMAIL', logo: 'https://x/g.png', connected: true, known: true }]);
  });

  it('still has the real logo before the list arrives, or signed out', () => {
    expect(rowsOf(asked, undefined)).toEqual([{ toolkit: 'gmail', name: 'Gmail', logo: 'https://logos.composio.dev/api/gmail', connected: false, known: false }]);
  });

  it('draws the SVG logos as SVG, which the native image cannot', () => {
    expect(isDrawing('https://logos.composio.dev/api/gmail')).toBe(true);
    expect(isDrawing('https://x/logo.svg?v=2')).toBe(true);
    expect(isDrawing('https://x/logo.png')).toBe(false);
  });
});
