const NEAR_BOTTOM_PX = 80;

type Scrolled = { scrollTop: number; clientHeight: number; scrollHeight: number };

export const atBottom = (box: Scrolled) => box.scrollHeight - box.scrollTop - box.clientHeight <= NEAR_BOTTOM_PX;

export function followBottom(node: HTMLElement) {
  let following = true;
  const onScroll = () => (following = atBottom(node));
  const observer = new MutationObserver(() => following && (node.scrollTop = node.scrollHeight));

  node.addEventListener('scroll', onScroll);
  observer.observe(node, { childList: true, subtree: true, characterData: true });

  return { destroy: () => (observer.disconnect(), node.removeEventListener('scroll', onScroll)) };
}
