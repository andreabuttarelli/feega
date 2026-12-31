import './remote-media.css';
import { shownMedia } from './ai-markdown';

export function remoteMedia(node: Node) {
  const onclick = (event: Event) => {
    const asked = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-remote]') : null;
    if (asked) {
      asked.outerHTML = shownMedia(asked.dataset.remote!, asked.dataset.alt ?? '');
    }
  };
  node.addEventListener('click', onclick);

  return { destroy: () => node.removeEventListener('click', onclick) };
}
