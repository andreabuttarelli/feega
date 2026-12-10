---
title: Editing translations
description: Edit text that comes from translation files, one language at a time.
sidebar:
  order: 21
---

When the text of an element comes from a translation call, Feega edits the message file of the language you are viewing instead of the code.

<video src="/videos/translations.mp4" autoplay muted loop playsinline style="width:100%;max-width:540px;border-radius:12px"></video>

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

## In CMS mode

CMS mode has the same language switcher, next to Invite client. The page form shows the fields of the language you view, each tagged with it. Under a field, Other languages lists the same key in the other languages. Open it to edit them: each one writes to its own message file. Text with placeholders opens as a field with locked chips. Pages show once, named without the language.

## Formatted values

A number or date that the code formats is shown by what it is, for example `price · EUR · it`. In the right bar and in the CMS form you edit the literal behind it:

| Code | Editable |
|---|---|
| `new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(1299)` | value, currency, options |
| `new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date('2026-12-09'))` | date, date and time style |
| `(1299).toLocaleString('it-IT', options)`, `toLocaleDateString` | value, currency, options |
| date-fns `format(new Date('2026-12-09'), 'PPP')` | date, pattern |
| next-intl `format.number(1299, options)`, `format.dateTime(date, options)` | value, currency, options |

The number or date and the currency must be written in the code. When they come from a variable the field is locked and the hint names where the value comes from.

## In Studio

The page form shows the fields of the active language. Under each field, Other languages lists the same key in the other languages. Open it to edit them. Publishing writes each language to its own file.
