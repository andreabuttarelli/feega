import { SOURCE_ATTR } from './runtime.js';
import { isRendered } from './rendered.js';

export const Matched = { Source: 'source', RoleName: 'role-name', Text: 'text', Contains: 'contains' };

const TEXTUAL = 'a,button,input,textarea,select,summary,label,[role]';
const SPACES = /\s+/g;

const ROLE_BY_TAG = { A: 'link', BUTTON: 'button', SUMMARY: 'button', SELECT: 'combobox', TEXTAREA: 'textbox', DIALOG: 'dialog' };
const ROLE_BY_INPUT = { checkbox: 'checkbox', radio: 'radio', submit: 'button', button: 'button', reset: 'button' };
const TEXTBOX = 'textbox';

const squeezed = (text) => (text ?? '').replace(SPACES, ' ').trim();

function shown(element) {
  return !element.hidden && element.getAttribute('aria-hidden') !== 'true' && !element.closest('[hidden]');
}

export function roleOf(element) {
  const explicit = element.getAttribute('role');
  if (explicit) {
    return explicit;
  }
  if (element.tagName === 'INPUT') {
    return ROLE_BY_INPUT[element.getAttribute('type') ?? ''] ?? TEXTBOX;
  }

  return ROLE_BY_TAG[element.tagName] ?? null;
}

function labelOf(element) {
  const doc = element.ownerDocument;
  const byId = element.id ? doc.querySelector(`label[for="${element.id}"]`) : null;

  return squeezed((byId ?? element.closest('label'))?.textContent);
}

export function nameOf(element) {
  const own = [element.getAttribute('aria-label'), squeezed(element.textContent), labelOf(element), element.getAttribute('title'), element.getAttribute('alt'), element.getAttribute('placeholder')];

  return own.find((name) => name) ?? '';
}

const named = (doc, accept, seen) => [...doc.querySelectorAll(TEXTUAL)].filter((element) => seen(element) && accept(element));

function bySource(doc, step, seen) {
  if (!step.src) {
    return [];
  }
  const same = [...doc.querySelectorAll(`[${SOURCE_ATTR}="${step.src}"]`)];
  const found = Number.isInteger(step.nth) ? [same[step.nth]].filter(Boolean) : same.filter(seen);

  const byName = step.name ? found.map((element) => controlNamed(element, step.name, seen)).filter(Boolean) : found;

  return byName.length > 0 ? byName : found;
}

function controlNamed(element, name, seen) {
  const wanted = name.toLowerCase();
  const own = (candidate) => nameOf(candidate).toLowerCase() === wanted;
  if (element.matches(TEXTUAL) && own(element)) {
    return element;
  }

  return [...element.querySelectorAll(TEXTUAL)].find((inner) => seen(inner) && own(inner)) ?? null;
}

const lower = (text) => text.toLowerCase();

function byRoleName(doc, step, seen) {
  if (!step.role || !step.name) {
    return [];
  }

  return named(doc, (element) => roleOf(element) === step.role && lower(nameOf(element)) === lower(step.name), seen);
}

function byText(doc, step, seen) {
  if (!step.name) {
    return [];
  }
  const wanted = lower(step.name);

  return named(doc, (element) => lower(nameOf(element)) === wanted, seen);
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function byContained(doc, step, seen) {
  if (!step.name) {
    return [];
  }
  const whole = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped(lower(step.name))}`, 'u');
  const found = named(doc, (element) => whole.test(lower(nameOf(element))), seen);

  return found.sort((a, b) => nameOf(a).length - nameOf(b).length);
}

const STRATEGIES = [
  [Matched.Source, bySource],
  [Matched.RoleName, byRoleName],
  [Matched.Text, byText],
  [Matched.Contains, byContained]
];

const SUBMIT = 'submit';
const LINK = 'a[href]';

function ableToSend(step, by, elements) {
  if (by === Matched.Source || (step.kind !== SUBMIT && !step.submits)) {
    return elements;
  }
  const able = elements.filter((element) => !element.matches(LINK));

  return [...able.filter((element) => element.form), ...able.filter((element) => !element.form)];
}

const renderedFirst = (elements) => [...elements.filter(isRendered), ...elements.filter((element) => !isRendered(element))];

export function matchCandidates(doc, step, seen = shown) {
  const all = STRATEGIES.flatMap(([by, find]) => renderedFirst(ableToSend(step, by, find(doc, step, seen))).map((element) => ({ element, by })));

  return all.filter((one, index) => all.findIndex((other) => other.element === one.element) === index);
}

export const matchStep = (doc, step) => matchCandidates(doc, step)[0] ?? null;

export function selectorOf(win, element) {
  const parts = [];
  for (let node = element; node && node.nodeType === 1 && node !== node.ownerDocument.body; node = node.parentElement) {
    if (node.id) {
      parts.unshift(`#${(win.CSS?.escape ?? ((raw) => raw))(node.id)}`);
      break;
    }
    const same = [...(node.parentElement?.children ?? [])].filter((one) => one.tagName === node.tagName);
    parts.unshift(`${node.tagName.toLowerCase()}:nth-of-type(${same.indexOf(node) + 1})`);
  }

  return parts.join(' > ');
}

export function describeStep({ role, name, src }) {
  if (name) {
    return `${role ?? 'element'} '${name}'`;
  }

  return `element at ${src ?? 'an unknown place'}`;
}
