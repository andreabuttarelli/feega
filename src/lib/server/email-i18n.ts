import { IntlMessageFormat } from 'intl-messageformat';
import { DEFAULT_LOCALE, isLocale, type Locale } from '$lib/i18n/locale';

// Server-side email copy. We deliberately do NOT use the svelte-i18n store here: it's a
// client/component-oriented singleton, unsafe under concurrent server requests. A plain
// dictionary rendered with intl-messageformat gives us correct ICU plurals per recipient.
// Note: ICU uses ' as an escape char, so we use typographic apostrophes (’) in copy.

type Dict = Record<string, string>;

const EMAIL: Record<Locale, Dict> = {
  en: {
    'auth.reset.subject': 'Reset your feega password',
    'auth.reset.heading': 'Reset your password',
    'auth.reset.intro':
      'We got a request to reset the password for your feega account. Tap the button below to choose a new one. The link expires in 1 hour.',
    'auth.reset.cta': 'Set a new password →',
    'auth.reset.footer': 'If you didn’t request this, you can safely ignore this email — your password won’t change.',
    'auth.signup.subject': 'Confirm your email for Feega',
    'auth.signup.heading': 'Confirm your email',
    'auth.signup.intro': 'Tap the button below to confirm this address and finish creating your Feega account. The link expires in 1 hour.',
    'auth.signup.cta': 'Confirm and continue →',
    'auth.signup.footer': 'If you didn’t create a Feega account, you can safely ignore this email.',
    'auth.existing.subject': 'Your Feega account',
    'auth.existing.heading': 'You already have an account',
    'auth.existing.intro': 'Someone, maybe you, tried to create a Feega account with this address. If it was you, tap the button below to set your password and sign in. The link expires in 1 hour.',
    'auth.existing.cta': 'Set a password and sign in →',
    'auth.existing.footer': 'If it wasn’t you, you can safely ignore this email. Nothing changed.',
    'invite.subject': '{inviter} invited you to {brand} on Feega',
    'invite.heading': 'Join {brand} on Feega',
    'invite.intro': '{inviter} invited you to join {brand} as {role}. Feega lets you design in your codebase.',
    'invite.role.owner': 'the owner',
    'invite.role.admin': 'an admin',
    'invite.role.developer': 'a developer',
    'invite.role.content_editor': 'a content editor',
    'invite.role.viewer': 'a viewer',
    'invite.roleNote.owner': 'Owners manage the team and its plan.',
    'invite.roleNote.admin': 'Admins can edit and manage the team, billing and GitHub.',
    'invite.roleNote.developer': 'Developers can edit the whole project with Feega.',
    'invite.roleNote.content_editor': 'Content editors edit the content of your sites in Studio and are free.',
    'invite.roleNote.viewer': 'Viewers can read everything and are free.',
    'invite.cta': 'Accept invite \u2192',
    'invite.footer':
      'The invite expires in 7 days. Sign in or sign up with this email address ({email}) to accept it.'
  }
};

export function emailLocale(v: string | null | undefined): Locale {
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

export function tEmail(locale: Locale, key: string, vars?: Record<string, unknown>): string {
  const dict = EMAIL[locale] ?? EMAIL[DEFAULT_LOCALE];
  const msg = dict[key] ?? EMAIL[DEFAULT_LOCALE][key] ?? key;
  return new IntlMessageFormat(msg, locale).format(vars) as string;
}
