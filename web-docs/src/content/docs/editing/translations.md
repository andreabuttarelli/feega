---
title: Editing translations
description: Edit text that comes from translation files, one language at a time.
sidebar:
  order: 21
---

When the text of an element comes from a translation call, Feega edits the message file of the language you are viewing instead of the code.

## Supported libraries

| Library | Calls | Message files |
|---|---|---|
| next-intl | `t('a.b')` with `useTranslations`, `getTranslations` | `messages/<locale>.json` |
| i18next, react-i18next | `t('a.b')`, `ns:key` | `locales/<locale>/<ns>.json`, `public/locales/...` |
| react-intl | `FormattedMessage id`, `formatMessage` | `lang/<locale>.json`, `locales/<locale>.json` |
| vue-i18n | `$t('a.b')`, `t('a.b')` | `locales/<locale>.json`, `i18n/<locale>.json` |
| svelte-i18n | `$_('a.b')`, `$t('a.b')` | `locales/<locale>.json` |
| Paraglide | `m.a_b()` | `messages/<locale>.json` from `project.inlang` |

Nested and flat dotted keys both work. Indentation, key order and the trailing newline are kept.

## Language switcher

When the project has more than one language, a language switcher appears in the top bar of the editor and of Studio. Choosing a language opens the same page in it, using the routing the site already has:

- URL prefix, such as `/it/pricing`.
- Query parameter.
- Cookie, set for the library, then the page reloads.
- Subdomain: the editor tells you to open the language's domain.

The language you view is the file you edit. The right bar shows the language, the file and the key.

## Placeholders

A message such as `Hello {name}` or `Hello {{name}}` is edited in the Translation field of the right bar. The placeholders show as locked chips: change the words around them, not the placeholders.

## Translation badge

A text that comes from a message file shows a small badge with a globe and its key, on the canvas when you hover or select it and in the right bar. Click the badge, or choose Open translations in the right bar, to open the Translations view.

## Translations view

The view replaces the canvas with a table. Rows are keys, grouped by namespace or nesting, and every language is a column. The selected text's key is scrolled into view and highlighted, with the keys around it.

- Edit any cell in place. It writes to that language's file and the preview reloads. Placeholders stay locked as chips.
- A key a language lacks, or an empty text, shows an orange dot. Edit the cell to add the key to that file. The missing filter lists only those rows.
- Search matches keys and the text of the shown languages.
- Languages shows or hides columns and moves them left or right.
- On narrow widths the columns scroll sideways and the key column stays in place.

Close the view with the close button or Esc. The selection stays.

## When a key is not found

The element stays code text and the hint names the key and the file, for example `Translation key a.b not found in messages/it.json`. Feega never guesses.

## In Studio

The page form shows the fields of the active language. Under each field, Other languages lists the same key in the other languages. Open it to edit them. Publishing writes each language to its own file.
