import { SOURCE_ATTR } from './runtime.js';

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

const named = (doc, accept) => [...doc.querySelectorAll(TEXTUAL)].filter((element) => shown(element) && accept(element));

function bySource(doc, step) {
  if (!step.src) {
    return null;
  }
  const same = [...doc.querySelectorAll(`[${SOURCE_ATTR}="${step.src}"]`)];
  const found = (Number.isInteger(step.nth) ? same[step.nth] : same.find(shown)) ?? null;

  return found && step.name ? (controlNamed(found, step.name) ?? found) : found;
}

function controlNamed(element, name) {
  const wanted = name.toLowerCase();
  const own = (candidate) => nameOf(candidate).toLowerCase() === wanted;
  if (element.matches(TEXTUAL) && own(element)) {
    return element;
  }

  return [...element.querySelectorAll(TEXTUAL)].find((inner) => shown(inner) && own(inner)) ?? null;
}

const lower = (text) => text.toLowerCase();

function byRoleName(doc, step) {
  if (!step.role || !step.name) {
    return null;
  }

  return named(doc, (element) => roleOf(element) === step.role && lower(nameOf(element)) === lower(step.name))[0] ?? null;
}

function byText(doc, step) {
  if (!step.name) {
    return null;
  }
  const wanted = lower(step.name);

  return named(doc, (element) => lower(nameOf(element)) === wanted)[0] ?? null;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function byContained(doc, step) {
  if (!step.name) {
    return null;
  }
  const whole = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped(lower(step.name))}`, 'u');
  const found = named(doc, (element) => whole.test(lower(nameOf(element))));

  return found.sort((a, b) => nameOf(a).length - nameOf(b).length)[0] ?? null;
}

const STRATEGIES = [
  [Matched.Source, bySource],
  [Matched.RoleName, byRoleName],
  [Matched.Text, byText],
  [Matched.Contains, byContained]
];

export function matchStep(doc, step) {
  for (const [by, find] of STRATEGIES) {
    const element = find(doc, step);
    if (element) {
      return { element, by };
    }
  }

  return null;
}

export function describeStep({ role, name, src }) {
  if (name) {
    return `${role ?? 'element'} '${name}'`;
  }

  return `element at ${src ?? 'an unknown place'}`;
}
