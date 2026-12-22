export const ROW_GAP_PX = 48;
export const NAME_GAP_PX = 12;
export const NAME_PX = 14;
export const NAME_INK = '#8f8f8f';
export const CELL_ATTR = 'data-feega-variant';
export const INDEX_ATTR = 'data-feega-index';

const ROW_PARAM = 'row';
const VARIANTS_PARAM = 'variants';
const WIDTH_PARAM = 'width';
const REV_PARAM = 'rev';

export const ROW_CSS = {
  row: `display:flex;align-items:flex-start;gap:${ROW_GAP_PX}px;width:max-content`,
  cell: (width) => `display:flex;flex-direction:column;align-items:flex-start;gap:${NAME_GAP_PX}px${width ? `;width:${width}px` : ''}`,
  name: `font:${NAME_PX}px system-ui;color:${NAME_INK};white-space:nowrap`
};

export function rowOf(search) {
  const params = new URLSearchParams(search);
  if (!params.has(ROW_PARAM)) {
    return null;
  }
  try {
    const list = JSON.parse(params.get(VARIANTS_PARAM) ?? '[]');
    const width = Number(params.get(WIDTH_PARAM));
    const variants = list.map((one) => ({ label: String(one.name), props: one.props && typeof one.props === 'object' ? one.props : {} }));

    return variants.length > 0 ? { variants, width: width > 0 ? width : 0, rev: params.get(REV_PARAM) ?? '' } : null;
  } catch {
    return null;
  }
}

export function cellRects(container) {
  return [...container.querySelectorAll(`[${CELL_ATTR}]`)].map((cell, at) => {
    const box = (cell.firstElementChild ?? cell).getBoundingClientRect();

    return { index: Number(cell.getAttribute(INDEX_ATTR) ?? at), label: cell.getAttribute(CELL_ATTR), x: Math.round(box.left), y: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) };
  });
}

export function rowExtent(container) {
  const boxes = [...container.querySelectorAll(`[${CELL_ATTR}]`)].map((cell) => cell.getBoundingClientRect());

  return { right: Math.max(0, ...boxes.map((box) => box.right ?? box.left + box.width)), bottom: Math.max(0, ...boxes.map((box) => box.bottom ?? box.top + box.height)) };
}
