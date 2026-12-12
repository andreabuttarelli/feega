const OPEN = 'open';
const KEEP_OPEN = '[data-keep]';

let wired = false;

const closeAll = () => document.querySelectorAll(`.fd-menu.${OPEN}`).forEach((menu) => menu.classList.remove(OPEN));

const wire = () => {
  if (wired) {
    return;
  }
  wired = true;
  document.addEventListener('click', (event) => !(event.target as HTMLElement).closest(KEEP_OPEN) && closeAll());
  document.addEventListener('keydown', (event) => event.key === 'Escape' && closeAll());
};

export const popover = (trigger: HTMLElement, menu: HTMLElement) => {
  wire();
  trigger.dataset.keep = '';
  trigger.addEventListener('click', () => {
    const wasOpen = menu.classList.contains(OPEN);
    closeAll();
    menu.classList.toggle(OPEN, !wasOpen);
  });
};
