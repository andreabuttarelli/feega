export enum BoardTool {
  Text = 'text',
  Image = 'image',
  Link = 'link',
  Doc = 'doc',
  View = 'view',
  Frame = 'frame',
  Component = 'component',
  Shapes = 'shapes'
}

export const TOOL_ORDER = [BoardTool.Text, BoardTool.Shapes, BoardTool.Image, BoardTool.Link, BoardTool.Doc, BoardTool.View, BoardTool.Frame, BoardTool.Component];

const LEAST_USED_FIRST = [BoardTool.Component, BoardTool.Frame, BoardTool.Doc, BoardTool.View, BoardTool.Link, BoardTool.Image, BoardTool.Text, BoardTool.Shapes];

export const SLOT_PX = 34;
export const FIXED_PX = 330;

export type Split = { shown: BoardTool[]; hidden: BoardTool[] };

export function splitTools(room: number): Split {
  const widthOf = (count: number) => FIXED_PX + count * SLOT_PX + (count < TOOL_ORDER.length ? SLOT_PX : 0);
  let kept = TOOL_ORDER.length;
  while (kept > 0 && widthOf(kept) > room) {
    kept--;
  }
  const dropped = new Set(LEAST_USED_FIRST.slice(0, TOOL_ORDER.length - kept));

  return { shown: TOOL_ORDER.filter((tool) => !dropped.has(tool)), hidden: TOOL_ORDER.filter((tool) => dropped.has(tool)) };
}
