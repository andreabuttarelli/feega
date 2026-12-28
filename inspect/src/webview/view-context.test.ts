import { describe, expect, it } from 'vitest';
import { WhereField, SwitchMode } from './editor-mode';
import { viewContext } from './view-context';

describe('what the agent is told about the view', () => {
  it('includes a diagram that does not draw, in every mode', () => {
    const told = viewContext(SwitchMode.Boards, { [WhereField.Diagram]: 'a diagram you wrote does not draw: Parse error on line 2' });

    expect(told[WhereField.Diagram]).toContain('Parse error on line 2');
  });

  it('says nothing about diagrams when all of them draw', () => {
    expect(viewContext(SwitchMode.Design, { [WhereField.Page]: '/' })).toEqual({ mode: 'design', page: '/' });
  });
});
