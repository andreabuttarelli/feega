---
title: Position and size
description: Size, spacing and position of an element.
sidebar:
  order: 6
---

- **Size** sets width and height, with min and max.
- **Spacing** sets padding and margin.
- **Position** sets the position type, the offsets and the z-index. Constraints and flex-child options appear when the element sits in a layout that uses them.

Each field accepts a typed value or a drag. Values are written in the project's [styling system](/styling/tailwind/): in Tailwind, an arbitrary value is used when no utility matches.

## On the canvas

Select an element in the Design tool and change it without opening the panel.

- **Spacing bars** drag padding, margin and gap. The value snaps to your project's scale, and the readout shows the step's name. Hold **Alt** for a free value.
- **Size grips** sit on the right edge (width), the bottom edge (height) and the corner (both). The page updates while you drag, and one edit is written when you let go, so one undo reverts it. Snapping and **Alt** work as for spacing. Double-click a grip to remove the fixed width or height. Inline elements have no grips, because width does nothing on them.
- **Arrow keys** never write absolute positions. In a flex or grid parent, the arrows along the layout axis move the element among its siblings. On an element that is positioned and already has an offset, they change that offset by 1 px, or 8 px with **Shift**; a quick run of presses is one edit and one undo. In any other case the arrows do nothing.

Size changes go to the device you are editing: on the Tablet frame they are written for that width only, in the same way as the Size fields.
