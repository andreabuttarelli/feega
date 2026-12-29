import { SOURCE_ATTR } from './runtime.js';
import { isRendered } from './rendered.js';

export const Matched = { Source: 'source', RoleName: 'role-name', Text: 'text', Contains: 'contains', Renamed: 'renamed' };

const TEXTUAL = 'a,button,input,textarea,select,summary,label,[role]';
const SPACES = /\s+/g;
const FIELD = 'input, textarea, select';
const BUTTON_INPUT = 'input[type="submit"], input[type="button"], input[type="reset"]';
const SENDERS = 'button:not([type]), button[type="submit"], input[type="submit"]';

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

function answersTo(element, name) {
  const wanted = lower(squeezed(name));
  const more = [element.matches(FIELD) ? element.getAttribute('name') : null, element.matches(BUTTON_INPUT) ? element.value : null];

  return [nameOf(element), labelOf(element), ...more].some((one) => one && lower(squeezed(one)) === wanted);
}

const named = (doc, accept, seen) => [...doc.querySelectorAll(TEXTUAL)].filter((element) => seen(element) && accept(element));

function bySource(doc, step, seen) {
  if (!step.src) {
    return [];
  }
  const same = [...doc.querySelectorAll(`[${SOURCE_ATTR}="${step.src}"]`)];
  const found = Number.isInteger(step.nth) ? [same[step.nth]].filter(Boolean) : same.filter(seen);

  return step.name ? found.map((element) => controlNamed(element, step.name, seen)).filter(Boolean) : found;
}

function controlNamed(element, name, seen) {
  if (element.matches(TEXTUAL) && answersTo(element, name)) {
    return element;
  }
  const inner = [...element.querySelectorAll(TEXTUAL)].find((one) => seen(one) && answersTo(one, name));
  if (inner) {
    return inner;
  }

  return answersTo(element, name) ? element : null;
}

const lower = (text) => text.toLowerCase();

function byRoleName(doc, step, seen) {
  if (!step.role || !step.name) {
    return [];
  }

  return named(doc, (element) => roleOf(element) === step.role && answersTo(element, step.name), seen);
}

function byText(doc, step, seen) {
  if (!step.name) {
    return [];
  }
  return named(doc, (element) => answersTo(element, step.name), seen);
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

const SUBMIT = 'submit';
const LINK = 'a[href]';

const sends = (step) => step.kind === SUBMIT || Boolean(step.submits);

const onlySender = (element) => element.matches(SENDERS) && element.form !== null && element.form.querySelectorAll(SENDERS).length === 1;

function byRename(doc, step, seen) {
  if (!step.name || !sends(step)) {
    return [];
  }

  return bySource(doc, { ...step, name: undefined }, seen).filter(onlySender);
}

const STRATEGIES = [
  [Matched.Source, bySource],
  [Matched.RoleName, byRoleName],
  [Matched.Text, byText],
  [Matched.Contains, byContained],
  [Matched.Renamed, byRename]
];

function ableToSend(step, by, elements) {
  if (by === Matched.Source || !sends(step)) {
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
