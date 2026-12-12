export const FREEZE = 'feega:freeze';
export const FREEZE_ATTR = 'data-feega-freeze';

const RULES = '*,*::before,*::after{animation-play-state:paused!important;transition:none!important;scroll-behavior:auto!important}';

export function freezePage(doc) {
  if (!doc.querySelector(`style[${FREEZE_ATTR}]`)) {
    const style = doc.createElement('style');
    style.setAttribute(FREEZE_ATTR, '');
    style.textContent = RULES;
    doc.head.appendChild(style);
  }
  doc.querySelectorAll('video').forEach((video) => video.pause());
}
