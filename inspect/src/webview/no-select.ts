const ATTR = 'data-no-select';
let locks = 0;

export function lockSelect(): () => void {
  let held = true;
  locks += 1;
  if (locks === 1) {
    document.documentElement.setAttribute(ATTR, '');
    document.documentElement.style.userSelect = 'none';
  }

  return () => {
    if (!held) {
      return;
    }
    held = false;
    locks -= 1;
    if (locks === 0) {
      document.documentElement.removeAttribute(ATTR);
      document.documentElement.style.userSelect = '';
    }
  };
}
