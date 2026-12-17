import { describe, expect, it } from 'vitest';
import { SwitchMode, WhereField } from './editor-mode';
import { viewContext } from './view-context';

const FACTS = { [WhereField.Page]: '/pricing', [WhereField.Collection]: 'posts', [WhereField.Entry]: 'Launch day', [WhereField.Frame]: '/pricing', [WhereField.Device]: 'phone', [WhereField.Persona]: 'Ada' };

describe('view context', () => {
  it('reports the page in Design and Changes', () => {
    expect(viewContext(SwitchMode.Design, FACTS)).toEqual({ mode: 'design', page: '/pricing' });
    expect(viewContext(SwitchMode.Changes, FACTS)).toEqual({ mode: 'changes', page: '/pricing' });
  });

  it('reports the collection and the entry in CMS', () => {
    expect(viewContext(SwitchMode.Cms, FACTS)).toEqual({ mode: 'cms', collection: 'posts', entry: 'Launch day' });
  });

  it('reports the frame and the device in Flows', () => {
    expect(viewContext(SwitchMode.Flows, FACTS)).toEqual({ mode: 'flows', frame: '/pricing', device: 'phone' });
  });

  it('reports only the mode in Design system', () => {
    expect(viewContext(SwitchMode.DesignSystem, FACTS)).toEqual({ mode: 'design-system' });
  });

  it('leaves out what is not open', () => {
    expect(viewContext(SwitchMode.Cms, { [WhereField.Collection]: 'posts', [WhereField.Entry]: null })).toEqual({ mode: 'cms', collection: 'posts' });
  });
});
