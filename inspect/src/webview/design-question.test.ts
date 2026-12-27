import { describe, expect, it } from 'vitest';
import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import { newStylesOf } from './design-question';

const row = (over: Partial<DiffRow>): DiffRow => ({ name: 'x', kind: Kind.Color, figma: '#000000', code: null, action: DiffAction.Add, ...over });

describe('the question about new colours and styles', () => {
  it('asks nothing when every style already exists in the project', () => {
    expect(newStylesOf([row({ action: DiffAction.Skip, code: '#000000' })])).toBeNull();
  });

  it('counts the new colours and fonts and leaves out sizes', () => {
    const asked = newStylesOf([row({ name: 'a' }), row({ name: 'b', kind: Kind.Font, figma: 'Inter' }), row({ name: 'c', kind: Kind.Radius, figma: '8px' })]);

    expect(asked?.keys.length).toBe(2);
  });

  it('names the closest colour the project already has', () => {
    const asked = newStylesOf([row({ name: 'fresh', figma: '#ff5200' }), row({ name: 'brand', action: DiffAction.Skip, figma: '#ff5100', code: '#ff5100' }), row({ name: 'ink', action: DiffAction.Skip, figma: '#111111', code: '#111111' })]);

    expect(asked?.closest).toEqual([{ name: 'fresh', figma: '#ff5200', mine: '#ff5100' }]);
  });
});
