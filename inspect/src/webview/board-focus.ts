export function focusEnd(node: HTMLElement) {
  node.focus();
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  range.collapse(false);
  const selection = node.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}
