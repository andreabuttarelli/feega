const PRIVATE_FIELD = 'input[type="email"], input[type="tel"], input[autocomplete^="cc-"]';
const PASSWORD_FIELD = 'input[type="password"]';

const isPrivateField = (node) => node?.matches?.(PRIVATE_FIELD) === true;

export function showsPrivateForm(doc) {
  const passwordTyped = [...doc.querySelectorAll(PASSWORD_FIELD)].some((field) => field.value !== '');
  const active = doc.activeElement;

  return passwordTyped || (isPrivateField(active) && active.value !== '');
}
