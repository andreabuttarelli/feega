import { describe, expect, it } from 'vitest';
import { BoardTool, FIXED_PX, SLOT_PX, TOOL_ORDER, splitTools } from './board-bar';

describe('splitTools', () => {
  it('shows every tool with room and nothing under the more menu', () => {
    const split = splitTools(FIXED_PX + TOOL_ORDER.length * SLOT_PX);

    expect(split.shown).toEqual(TOOL_ORDER);
    expect(split.hidden).toEqual([]);
  });

  it('drops the least used tool first and keeps the order of the rest', () => {
    const split = splitTools(FIXED_PX + TOOL_ORDER.length * SLOT_PX - 1);

    expect(split.hidden).toEqual([BoardTool.Frame, BoardTool.Component]);
    expect(split.shown).toEqual(TOOL_ORDER.slice(0, 5));
  });

  it('pays one slot for the more menu once something is hidden', () => {
    const split = splitTools(FIXED_PX + 4 * SLOT_PX + SLOT_PX);

    expect(split.shown).toHaveLength(4);
    expect(split.hidden).toHaveLength(3);
  });

  it('hides every tool when there is no room, text last', () => {
    expect(splitTools(0).shown).toEqual([]);
    expect(splitTools(FIXED_PX + 2 * SLOT_PX).shown).toEqual([BoardTool.Text]);
  });
});
