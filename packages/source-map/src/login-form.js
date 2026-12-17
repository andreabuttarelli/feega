import { waitQuiet } from './quiet.js';
import { typeInto } from './replay.js';

export const LOGIN = 'feega:login';
export const LOGGED_IN = 'feega:logged-in';

const PASSWORD = 'input[type="password"]';
const IDENTITY_TYPES = new Set(['text', 'email', 'tel', '']);

const shown = (element) => !element.hidden && !element.closest('[hidden]');

function identityBefore(password) {
  const scope = password.form ?? password.ownerDocument;
  const fields = [...scope.querySelectorAll('input')];

  return fields
    .slice(0, fields.indexOf(password))
    .reverse()
    .find((field) => IDENTITY_TYPES.has(field.getAttribute('type') ?? '') && shown(field));
}

function submit(password) {
  const form = password.form;
  if (!form) {
    return;
  }
  typeof form.requestSubmit === 'function' ? form.requestSubmit() : form.submit();
}

export function fillLogin(win, account, done) {
  const password = [...win.document.querySelectorAll(PASSWORD)].find(shown);
  const path = win.location.pathname;
  if (!password) {
    done({ ok: false, path });
    return;
  }
  const identity = identityBefore(password);
  identity && typeInto(win, identity, account.email);
  typeInto(win, password, account.password);
  submit(password);
  waitQuiet(win, () => done({ ok: true, path }));
}
