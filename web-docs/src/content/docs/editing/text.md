---
title: Text
description: Edit text in place and style it with Typography.
sidebar:
  order: 3
---

## Editing the words

Double-click a selected text element and type. The change is written to the markup in your source.

Feega writes text that lives in markup. Text that comes from data or a computed expression is refused with a message that points at the line, so you can change it where it is defined.

Text passed to a component as children, such as `<CardTitle>Total Revenue</CardTitle>` rendered by a shadcn-style `CardTitle`, is written where you typed it: in the page that uses the component, not in the component file. If the same text is written in more than one place, Feega lists the places and asks you to edit one of them.

Text a component receives as a prop, such as `<h2>{title}</h2>` rendered from `<Head title="an IDE focused" />`, is written where the prop is passed: the string at the usage, or the constant or object field it points to in that file. Svelte, React, Vue and Astro are covered.

### Text behind a function

A call that wraps one value, such as `{lower('Works with')}`, `{upper(LABEL)}` or `{capitalize(copy.title)}`, is edited through to the string it wraps, and the call stays. What you type is written as typed. Words you do not touch keep the casing they have in the source.

### Translated sites

When the text is a message lookup, such as `t('home.title')`, `$_('home.title')`, `m.home_title()` or `<Trans i18nKey="home.title" />`, Feega edits the value in the message file of the language the frame shows. The other languages and the code are not touched. A `lower()` or `upper()` around the lookup stays.

| Library | Message files |
|---|---|
| next-intl | `messages/{locale}.json` |
| i18next, react-i18next | `public/locales/{locale}/{ns}.json` and similar layouts |
| react-intl | `lang/{locale}.json` and similar layouts |
| vue-i18n | `locales/{locale}.json` and similar layouts |
| svelte-i18n | `src/lib/i18n/{locale}.json` and similar layouts |
| Paraglide | `messages/{locale}.json` |

A message with placeholders such as `{name}` is edited from the Translation field in the right bar, and the placeholders have to stay. Next to computed text, only the translated part changes.

Text that comes from a computed expression or data is refused with the expression and the line, for example "This text comes from `{subtitle}`: edit it in src/Hero.svelte:5".

## Typography

The Typography section covers font family (with a font picker), weight, size, line height, letter spacing, alignment and decoration. The text colour is a layer, like any [fill](/editing/fills-and-gradients/): it can be a solid colour or a gradient.

### Changing the tag

In its own Tag section above Typography, on a plain HTML text element (`h1`–`h6`, `p`, `span`, `label`, `blockquote`, `strong`, `em`, `small`), the picker switches it to another tag of that list. Feega renames the opening and closing tag in your source and keeps the attributes and children. Undo and redo work like any other edit, and the element stays selected. If the element is written inside a component used more than once, a note under the picker says how many uses change. Components and self-closing tags have no Tag section.
