---
title: Form messages
description: Edit validation messages, labels, placeholders, submit and success texts of a form.
sidebar:
  order: 22
---

The texts of a form are not always on the page: a validation message only shows once someone gets a field wrong. Feega finds them in the code and lists them in the page form, in the editor's CMS mode and in Studio, under Form messages.

## What Feega finds

| Kind | Where it looks |
|---|---|
| Validation message | The message of `zod`, `yup`, `valibot`, `joi`, `react-hook-form` and `vee-validate` rules: `z.string().min(1, 'Required')`, `{ message: '...' }`, `required_error`, `required: '...'`, `.refine(fn, '...')`, `v.minLength(3, '...')` |
| Field label | `<label>` and `<legend>` text in a form, and `label:` keys |
| Placeholder | `placeholder="..."` and `placeholder:` keys |
| Submit button | A `<button>` that submits, and `submitLabel` keys |
| Success message | `success`, `sent` and `thanks` keys, `toast.success('...')`, and the element shown after `succeeded` or `submitted` (Formspree, Netlify forms, react-hook-form) |

Validation messages are only taken from a file that imports one of those libraries. Everything is plain text in your code, so it is written back like any other text.

## Editing

Change the text in the field. A message used in several places is one field and changes in every place. In the editor each change is one undo step. In Studio it is published like any other text.

## Limits

- A message built in code, such as `` `${field} is required` `` or a function, is not a literal and is not listed.
- Messages that live in a translation file are edited as translations.
- The list is for the whole project, not only the open page.
