export const NEW_TEXT = 'Text';

const isField = (node: HTMLElement): node is HTMLInputElement | HTMLTextAreaElement => node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement;

export function focusEnd(node: HTMLElement) {
  node.focus();
  if (isField(node)) {
    node.setSelectionRange(node.value.length, node.value.length);

    return;
  }
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  range.collapse(false);
  const selection = node.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export function focusAll(node: HTMLElement) {
  node.focus();
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  const selection = node.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}
