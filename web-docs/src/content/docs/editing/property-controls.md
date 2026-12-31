---
title: Property controls
description: How Feega picks a control for each prop of a component, and the JSDoc tags that tune it.
sidebar:
  order: 12
---

When you [focus a component](/editing/focus/), the Props section of the right bar shows one control per prop. Feega reads the prop types, names and defaults in your code and picks the control. Nothing is added to your components: no wrapper, no `addPropertyControls`. It works the same for React (`.jsx`, `.tsx`), Svelte, Vue and Astro.

In the chat layout, selecting an element opens the manual controls in a floating panel on the right of the canvas, facing the layers on the left. The chat stays open beside it. Drag the left edge to resize the panel. It has a compact source pill (`file:line`), icon action buttons, an inline breakpoint and scope bar, and bordered property fields. Shared component instances offer a **Detach this element** action.

## How a control is picked

The first row that matches wins.

| Prop | Control |
|---|---|
| `string`, named `description`, `body`, `text`, `content`, `message`, `bio`, `summary` or `caption` | Multiline text |
| `string`, named like `color`, `bg`, `fill`, `stroke`, `background` or `tint`, or with a CSS colour default | Colour picker with the project colours as swatches |
| `string`, named `src`, `image`, `img`, `avatar`, `logo`, `poster`, `photo`, `picture`, `cover` or `banner` (a `Url` suffix is fine) | Image picker: project images, upload into the public or static folder, or a pasted URL |
| `string`, named `href`, `url`, `to` or `link` | Link field that suggests the routes of the project |
| `string`, named `font`, `fontFamily` | Font picker with the fonts of the project |
| any other `string` | Text |
| `number`, named `opacity` | Slider from 0 to 1, step 0.01 |
| `number`, named `progress` | Slider from 0 to 100, in `%` |
| `number`, named like `duration`, `delay`, `timeout` or `interval` | Number in `ms` |
| `number`, named like `width`, `height`, `size`, `radius`, `gap`, `padding`, `margin`, `offset`, `blur` or `spacing` | Number in `px` |
| any other `number` | Number field. Drag its label to scrub the value |
| `number` with `@min` and `@max` | Slider |
| `boolean` | Toggle |
| union of string literals, 4 options or fewer | Segmented control |
| union of string literals, 5 options or more | Dropdown |
| union of more than 4 numbers | Slider that steps through the values |
| TypeScript `enum` | Same as a union of its values |
| `Date` | Date picker |
| array | List: add, remove and drag to reorder, each item with the control of its type |
| object, interface or type literal | Collapsible group with one control per field |
| `ReactNode`, `children`, Svelte snippets, Vue slots | Content: a text value |
| function or event handler | Not a row. Listed as "handled in code" |

A string that is not matched by name is still a colour when its default is a hex, `rgb()`, `hsl()`, `oklch()` or `lab()` value. A union is never turned into an image or a link by its name.

## Tune a control with JSDoc

A JSDoc comment on a prop in your own types changes its control. The tags are plain comments, so the component stays ordinary code.

```tsx
type Props = {
  /** @min 8 @max 40 @step 2 @unit px @control slider */
  radius?: number;
  /** @control image @label Cover picture */
  hero?: string;
  /** @hidden */
  debug?: boolean;
};
```

| Tag | Effect |
|---|---|
| `@min`, `@max`, `@step` | The range of a number. With both `@min` and `@max` the control is a slider |
| `@unit` | The unit shown after a number |
| `@control` | Forces a control: `text`, `textarea`, `number`, `slider`, `toggle`, `color`, `image`, `link`, `font` or `date`. An unknown name is ignored |
| `@label` | The name shown in the bar |
| `@hidden` | Leaves the prop out of the bar |

Tags can sit on one line or on several lines. A comment must be a `/** */` block directly above the prop.

## Defaults and reset

The default comes from the destructuring default (`{ size = 'md' }`), `defaultProps` or the Vue and Svelte equivalents. A prop you changed shows a reset arrow. Reset puts the default back in the preview and, on **Apply to page**, removes the attribute from the instance in your source.

## What is written to the source

**Apply to page** changes only the attributes of the selected instance and keeps the rest of the file as it was. Plain text becomes `title="Hello"`; numbers, booleans, lists, objects and dates become expressions such as `count={3}` or `tags={["a","b"]}`; text with quotes or braces becomes an expression too. Colours, links and fonts are strings. An image is written as the URL or path you picked. Props that are bound to an expression in the usage are shown as dynamic and are not overwritten blindly. Children and handlers stay in code.

## Agents

An agent connected through [MCP](/more/connect-your-agent-via-mcp/) can read the controls with `feega_prop_controls` and set props with `feega_set_props`. Values are checked against the same controls first, and nothing is written when one is invalid.
