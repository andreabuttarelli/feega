const END_SLACK_PX = 1;

type Scrolled = { scrollTop: number; clientHeight: number; scrollHeight: number };
type Wheel = { deltaY: number; inside: Scrolled[] };

export const canScrollBy = (box: Scrolled, deltaY: number): boolean => (deltaY < 0 ? box.scrollTop > 0 : box.scrollTop + box.clientHeight < box.scrollHeight - END_SLACK_PX);

export const wheelGoesToChat = ({ deltaY, inside }: Wheel, chat: Scrolled): boolean => !inside.some((box) => canScrollBy(box, deltaY)) && canScrollBy(chat, deltaY);

const scrollsY = (node: HTMLElement): boolean => /auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight;

function scrollersBetween(target: EventTarget | null, root: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let node = target instanceof HTMLElement ? target : null; node && node !== root; node = node.parentElement) {
    if (scrollsY(node)) {
      found.push(node);
    }
  }

  return found;
}

export function wheelToChat(root: HTMLElement) {
  const onWheel = (event: WheelEvent) => {
    const chat = root.querySelector<HTMLElement>('[data-chat-scroller]');
    if (!chat || chat.contains(event.target as Node)) {
      return;
    }
    if (!wheelGoesToChat({ deltaY: event.deltaY, inside: scrollersBetween(event.target, root) }, chat)) {
      return;
    }
    event.preventDefault();
    chat.scrollBy({ top: event.deltaY });
  };

  root.addEventListener('wheel', onWheel, { passive: false });

  return { destroy: () => root.removeEventListener('wheel', onWheel) };
}

export function scrollbarWidth(node: HTMLElement) {
  const measure = () => node.parentElement?.style.setProperty('--chat-sbw', `${node.offsetWidth - node.clientWidth}px`);
  const observer = new ResizeObserver(measure);
  observer.observe(node);
  measure();

  return { destroy: () => observer.disconnect() };
}
