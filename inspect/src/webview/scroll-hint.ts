export enum Edge {
  Start = 'start',
  End = 'end'
}

const SLACK_PX = 2;

export function edgesHidden(position: number, visible: number, total: number): Edge[] {
  const hidden: Edge[] = [];

  if (position > SLACK_PX) {
    hidden.push(Edge.Start);
  }
  if (position + visible < total - SLACK_PX) {
    hidden.push(Edge.End);
  }

  return hidden;
}

export function scrollHint(node: HTMLElement) {
  const mark = () => {
    const hidden = edgesHidden(node.scrollLeft, node.clientWidth, node.scrollWidth);
    node.parentElement?.setAttribute('data-more', hidden.join(' '));
  };

  const watcher = new ResizeObserver(mark);
  watcher.observe(node);
  node.firstElementChild && watcher.observe(node.firstElementChild);
  node.addEventListener('scroll', mark, { passive: true });
  mark();

  return {
    destroy() {
      watcher.disconnect();
      node.removeEventListener('scroll', mark);
    }
  };
}
