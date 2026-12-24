const NEAR_BOTTOM_PX = 80;

type Scrolled = { scrollTop: number; clientHeight: number; scrollHeight: number };

export const atBottom = (box: Scrolled) => box.scrollHeight - box.scrollTop - box.clientHeight <= NEAR_BOTTOM_PX;

export function followBottom(node: HTMLElement, onchange: (following: boolean) => void = () => undefined) {
  let following = true;
  const onScroll = () => {
    const now = atBottom(node);
    now !== following && onchange(now);
    following = now;
  };
  const observer = new MutationObserver(() => following && (node.scrollTop = node.scrollHeight));

  node.addEventListener('scroll', onScroll);
  observer.observe(node, { childList: true, subtree: true, characterData: true });

  return { destroy: () => (observer.disconnect(), node.removeEventListener('scroll', onScroll)) };
}
