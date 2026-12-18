const HIDDEN_VISIBILITY = new Set(['hidden', 'collapse']);

const MENU_NAME = /menu|navigation|\bnav\b/i;

const CLOSED_TOGGLES = 'summary,[aria-expanded="false"]';

const ancestorsOf = (element) => {
  const chain = [];
  for (let node = element; node; node = node.parentElement) {
    chain.push(node);
  }

  return chain;
};

const insideShutDetails = (element) =>
  ancestorsOf(element).some((node) => node.parentElement?.tagName === 'DETAILS' && !node.parentElement.open && node !== node.parentElement.querySelector(':scope > summary'));

export function isRendered(element) {
  const win = element.ownerDocument.defaultView;
  const own = win.getComputedStyle(element);

  return !HIDDEN_VISIBILITY.has(own.visibility) && !insideShutDetails(element) && ancestorsOf(element).every((node) => !node.hidden && win.getComputedStyle(node).display !== 'none');
}

const nameOf = (toggle) => [toggle.getAttribute('aria-label'), toggle.textContent, toggle.id].join(' ');

function controllingToggle(element) {
  const doc = element.ownerDocument;

  return ancestorsOf(element)
    .filter((node) => node.id)
    .flatMap((node) => [...doc.querySelectorAll(`[aria-controls~="${node.id}"][aria-expanded="false"]`)])
    .find(isRendered);
}

function shutSummary(element) {
  return ancestorsOf(element)
    .map((node) => (node.tagName === 'DETAILS' && !node.open ? node.querySelector(':scope > summary') : null))
    .filter((summary) => summary && !summary.contains(element))
    .find(isRendered);
}

function namedToggle(element) {
  return [...element.ownerDocument.querySelectorAll(CLOSED_TOGGLES)].find((toggle) => isRendered(toggle) && MENU_NAME.test(nameOf(toggle)));
}

export const menuToggleFor = (element) => controllingToggle(element) ?? shutSummary(element) ?? namedToggle(element) ?? null;
