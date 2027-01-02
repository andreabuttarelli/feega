---
title: Boards
description: Keep notes, images, links and docs next to your app on an infinite canvas. Every item is a file in your project, so agents and teammates edit them too.
sidebar:
  order: 28
  badge:
    text: Beta
    variant: note
---

Boards are in beta. They work, some details will change, and we want to hear what is missing: support@feega.app.

A board is a free canvas for the material around your design work: a sentence you do not want to lose, a screenshot, a link, a short doc. Open Boards in the mode rail. It opens on the last board you used. With no board yet, the canvas explains what a board is and offers New board. The left bar lists your boards above their items.

There is no panel around the items. They sit on the canvas anywhere, in every direction, negative positions included. Opening a board, or choosing Zoom to fit in the bottom bar, fits all its visible items in view, clear of that bar. When a board's saved position would show none of its items, it opens fitted instead. Entering an item always fits it in the free area, never beyond 100%. Choosing an item in the list, adding it, pasting it, opening a link to it, or an agent adding it while you watch moves the camera only if the item is not whole in the free area or is drawn under 25%: it then fits the item there, never beyond 100%. If you moved the camera yourself, an agent's new item leaves it alone.

## Items

| Kind | What it is | Edit |
|---|---|---|
| Text | Plain text on the canvas, no card behind it. Start it with `# ` to make it a large title | Double-click |
| Image | A png, jpg, webp, gif or svg up to 8 MB | Move and resize |
| Link | The title, the site and the picture of a page, fetched when you add it | Double-click to change the address, Cmd or Ctrl and double-click to open it |
| Doc | Markdown, shown as a document | Double-click to edit the markdown |
| Graphic frame | A poster or social post written in code, at a fixed size | Select it, double-click to select elements inside |
| Component | One component of your app with its variants side by side | Select a variant to edit its props, double-click to select elements inside |
| Shape | A labelled rounded box, section container or table, in one of the board colours | Double-click to edit the title and text; double-click a table cell to edit the grid |
| Connector | A straight or elbow line between two points or two items, following them when they move | Double-click to edit the label |

Add an item from the bottom bar, or paste or drop onto the canvas: an image becomes an image (also when the new board's name field has focus), a link becomes a link (in the name field it stays text), a short text becomes text and a long text or markdown becomes a doc. New items land under the pointer, or in the centre of the view.

Feega reopens on the board you left, at the position and zoom you left it, in the mode you had selected.

A doc is named after its first heading. A new doc starts with a placeholder heading that is skipped once you write your own. Two app views that would get the same name are numbered ("Pricing · desktop 2").

A new board's folder in `.feega/boards` follows its title until you add something to it. After that the folder keeps its name.

## Shapes, connectors and sections

The **Shapes** button in the bottom bar opens a grid with every shape in the registry: rectangle, circle, pill, diamond, hexagon, parallelogram, cylinder, horizontal cylinder, document, cloud, person, section and table, plus an elbow arrow and a straight line. Hover an icon for its name, or move through the grid with the arrow keys. Pick one, then click the board to drop it at its default size or drag to size it. `Esc` cancels. The new item is selected, ready to type.

- **Shape text.** Double-click a shape to edit its title and text in place. Double-click a table to edit its cells; the toolbar above it adds and removes rows and columns. `Esc` or a click outside ends the edit. Typing in an item never triggers board shortcuts.
- **Connectors.** Hover or select any item to see four small handles on its sides. Drag from one to another item to connect them, snapping to the nearest side; release on empty board to leave a free end there. Select a connector and drag either end handle to attach it to another item or move the free point. The line follows its items while they are dragged or resized. Click near a line (a 12 px hit area, not the whole box) to select it; double-click it to edit its label.
- **Selection bar.** The small bar over the selection has the fill palette for shapes and, for connectors, elbow or straight routing and an arrow at the start and at the end. It works on several selected shapes at once.
- **Sections.** A section draws behind the other items. Drag its title or border to move it with its contents; clicking or marquee-selecting inside it reaches the items on top instead of the section.
- **Copies and deletes.** Duplicating or pasting connected shapes together keeps the copies connected to each other. Deleting a shape leaves its connectors with a free end where it was.

## Graphic frames

The frame button in the bottom bar adds a graphic frame: Link preview (1200×630), Post (1080×1350) or Story (1080×1920), or any size you type as width × height. A frame is a file of the board folder written in your project's framework: `.tsx` in React, `.svelte` in Svelte and SvelteKit, `.vue` in Vue and Nuxt. It is rendered by your project's own dev server, so it can use your components, styles and fonts. Nothing is added to your production build. In a folder without an app, or with another framework, a frame is a plain `.html` file.

Click a frame to select it. Double-click to go inside: click an element to select it, and the right bar shows its properties as for any page. Double-click a text to edit it. Changes are written to the frame's source (a colour lands in the CSS module next to it, as in your pages). Press `Esc` to finish editing a text and stay inside, and `Esc` again to go back to the frame.

A frame has a fixed size, so it has no breakpoints: every edit goes to its base style. With the frame selected, the right bar shows its width and height; change them there and the code follows.

A new frame is named after its main heading. Double-click its row in the tree, or its name above the frame, to rename it.

With the frame selected, `1x` and `2x` next to it export a PNG. The button shows `Exporting…` until it ends, then a line says where the file went or why it could not be made. The desktop app asks where to save, starting in Downloads, and the line has a `Show in folder` button. VS Code and the browser copy it to your Downloads folder. Either way a copy also goes into `exports/` in the board folder, which agents read. In the desktop app the PNG is a screenshot of the frame page in a real browser window, so fonts, weights and line breaks match the board. In VS Code and the browser it is drawn from the page after fonts and images have loaded, and can differ in small details.

Saving a frame through `feega_boards` returns facts measured in the rendered frame: text below 24px at 1080px wide (scaled for other widths), text cut or outside the frame, and low contrast. Frames need your app running to be drawn. Without a dev server they show their [saved picture](#pictures-without-a-server), or are [drawn from their source](#frames-drawn-from-their-source), and nothing else on the board is affected. `feega_boards` tells an agent which framework the frame is written in, and refuses a frame in the wrong one with the reason.

## One frame in its own tab

In the layout with the chat on the left, one item of a board can have a tab of its own, named after it: a graphic frame, an image, an app view or a component. It is fitted to the free area and shows every change at once, whoever makes it.

- From the `+` menu of the tabs, choose **boards**, open the list next to a board and choose the frame. The search of the menu finds it by name.
- On the board, select the frame and choose **Open in a tab** in the small bar near it.
- In the chat, click the link an agent gives to a frame.
- An agent opens it with `feega_show`: `{"action":"open","kind":"board","target":"posters","frame":"launch"}`.

Editing works as on the board, except for what needs the other items: moving, stacking and adding. The arrow with the board's name, top left, goes back to the whole board. The arrow on the tab lists the other frames of the board. If the frame is deleted, the tab says so and offers the board. A graphic frame in its own tab behaves as on the board.

## Components

A component item shows one component of your app on its own, with its variants in a row and each variant's name under it. It is rendered by your dev server, in its own frame, so it uses your styles. Without a dev server the item shows its [saved picture](#pictures-without-a-server), or its name when there is no picture yet. A component that cannot render on its own shows its name and what it needs on that item only. When its props cannot be read from the source, the right bar takes them as JSON.

- **Add component** in the bottom bar lists your project's components, with search. In the Components panel, **Add to board** (or a drag onto the board) does the same. In Focus view, **Add to board** keeps the props you set.
- **Add variant** duplicates the selected variant. **Suggest variants** builds variants from the prop types: one per option of a select, the opposite of each toggle. It makes no model call, and says so when no prop can vary. The bar also sets the width.
- Selecting a variant shows its props in the right bar. They are saved in the board file only. Your app is not changed, and the bar says so.
- Double-click to go inside and select an element. That edits the component's own source file, which the bar names, and every variant updates.
- The tree lists the component, its variants, then the elements.

### The area of a component

Every component has an area, with handles on its corners and sides. Resizing it changes the real space the component gets: its container and its viewport, so container queries, `vw`, `vh` and media queries answer to it. It is not a zoom. The component lays itself out again while you drag, and the size is saved. Content larger than the area is cut at its edge. The minimum is 24 px, `Shift` keeps the proportion, and one drag is one undo step.

- **Hug or fixed**, for width and height each. Dragging a handle fixes that direction. Double-click the handle to hug the content again. The right bar has the same choice: W and H with Hug or Fixed.
- **First size.** A component with a size of its own (a button, a badge) hugs it. Feega measures every other one in two containers of different size. One that follows the container fills it, and so does one that comes out empty in a direction: it gets 1280×800 when it fills the page, or 480 wide when it is a block. This size is not written to the file until you change something.
- **Variants** share the area side by side. Groups and Zoom to fit work as before.
- The picture a component shows at rest is taken at the density the current zoom needs, and again after a resize or a zoom.

`feega_board_component_add` and `feega_board_component_set` take `width` and `height` for the area (`0` in `component_set` hugs again) and answer with the size the component took, a number or `hug` for each side.

Components use the same mount route as frames: React, Vue and Svelte. A component that needs a router, a theme or data renders as it does in the Components panel.

## Pictures without a server

While a board is open and your app runs, Feega saves a picture of each graphic frame, app view and component, one at a time and only while the board is still. Without a dev server the board shows these pictures at once, and you can zoom, pan, move, select and comment as usual. Editing what is inside an item needs the app. A picture drawn before the item or its component file changed says **Older picture**. When the app is back, the live item replaces its picture.

Pictures are WebP files, at most 1600 px on the long side, in the `pictures/` folder of the board. Commit them with the board. A picture is written again only when what it is drawn from changes (the item, its size, or the component file), not each time you open the board. A change elsewhere, a global style for example, does not count. Deleting an item or a board deletes its pictures. Feega never wakes a Cloud machine to take one.

## Frames drawn from their source

When your app is off and a React, Svelte or HTML graphic frame has no up to date picture, Feega draws it from its files. The drawing is still: effects and mount hooks do not run. A frame that needs an image or font file, a package of its own, data, the browser while it renders, a shader, a Tailwind config or app providers is not drawn, and shows its older picture or its name. Frame code runs isolated, without network access.

## Arranging items

The bottom bar holds Talk and Ask, the board's tools (text, shapes, image, link, doc, app view, graphic frame, component), then undo, redo and Zoom to fit. When the window is narrow the least used tools move under the three dots, never into a second row. Select items and a small bar floats above the selection, below it when there is no room above. With two or more items it aligns them (left, centre, right, top, middle, bottom) or distributes them evenly (three or more). Bring to front and send to back work on one item or many: `Cmd` or `Ctrl` with `]` and `[`. The arrow keys move the selection by 1 pixel, `Shift` with an arrow by 10. Locked items stay put. Each step is one undo. `Cmd` or `Ctrl` with `C` copies the selected items and `V` pastes them into any board, keeping how they sit against each other.

## The layers tree

The layers button in the bottom bar opens the tree. It lists the board, its items, and every element inside each frame, with the same names, icons and nesting as Layers in the page editor. The tree is there as soon as the board opens: frames are read from their files, so nothing needs to be selected or expanded first. A frame that cannot be read (a syntax error, say) shows "Can't read" and a Retry on its own row, and the others are not affected. An app view that is slow or asleep shows "Loading…" and is read again when it wakes; it turns to "Can't read" only after it stays silent three times. Expansion is remembered per board while the app is open.

Double-click a row, or press `F2`, to rename it. Click a row to select the element: the frame is brought into view and mounted if needed, and the right bar shows its properties. Selecting on the canvas opens and scrolls to its row. Hover a row to outline the element, and the other way round. Shift or cmd-click selects several, the eye and lock buttons hide and lock, drag reorders, and right-click opens the same menu as in Layers. Long trees scroll smoothly: only the visible rows are drawn. Native items (text, image, link, doc) have no children. Press Enter on a text element's row to edit its text on the canvas.

## Select and move

Click an item to select it. Shift-click adds to the selection. Drag on empty space to select with a rectangle. Drag to move, drag a grip to resize. Hold Space, or use the middle mouse button, to pan with the pointer. Scroll pans and pinch or Cmd and scroll zooms, also when the pointer is over an item.

| Key | Does |
|---|---|
| `Backspace`, `Delete` | Delete the selection |
| `Cmd D` | Duplicate |
| `Cmd Z`, `Shift Cmd Z` | Undo, redo (files included) |
| `Cmd A` | Select all items |
| `Esc` | Clear the selection |

In the tree the items are the layers of the board, topmost first. Click a row to select the item and bring it into view, drag a row to change the stacking order, hide or lock it with the icons on the row, right-click for Duplicate, Bring to front, Send to back and Delete. Hide and lock are saved in the board file, so they stay with the board across restarts and can be undone. A locked frame cannot be entered, and a hidden one is not drawn.

## Boards

The plus next to Boards makes a new board. Double-click a board to rename it. The trash icon asks twice before it deletes the board and its files.

## Everything is a file

A board is a folder of files in the project:

```
.feega/boards/pricing/
  board.json        title and one line per item: id, kind, x, y, w, h, author, source
  text-k3j2ab.txt   the content of one text item
  doc-91hd0q.md     the content of one doc
  frame4hjall.tsx   the code of one graphic frame (.svelte or .vue in those projects)
  exports/          PNGs exported from frames
  pictures/         what frames, views and components show without a server
  link-ab12cd.json  url, title, site and picture of one link
  image-x82nq1.png  the image
```

Each item has its own content file, so two people or two agents editing different items never conflict. The layout is one line per item, so a merge stays readable. Commit `.feega/boards`: it is your team's board.

An agent or a teammate that edits these files changes the open board within a second. The editor and an agent's tool lock the board while they write it, so changes made at the same moment all land. If an agent rewrites a text or doc while you are typing in it, your version stays in place and the agent's version is kept next to it as an item named "(other version)".

## In the browser, without starting Cloud

Boards also open at [oh.feega.app](https://oh.feega.app). Choose **Boards** on a project's card, then a board, on a computer or a phone. Nothing has to start first. Feega reads each board through your team's GitHub connection.

- Everybody who can see the project can look at its boards. People who can edit it can also move, resize, arrange, add, change and delete texts, notes, links and images, rename the board, make a new one, and undo and redo.
- Changes save by themselves. The words beside the title say **Saved**, **Saving…** or **Not saved yet**. If you close the page, lose the connection or get signed out first, the changes stay in that browser and Feega offers to put them back.
- People on the same board see each other beside the title, with their pointer, what they selected and their changes as they happen. People who can only look see the changes too. Undo touches only your own.
- If two people change the same text, both versions stay on the board.
- While the project is open in Cloud its boards are read only here. Change them there, or come back when it closes.
- Asking Feego, graphic frames, components, app views and exports need the project. **Open project** opens it, and your board changes are there.
- Large pictures are made smaller when you add them.

## App views

An app view is the running app on the board, in a specific state: a page on a device, scrolled to a point, with some elements already clicked. It is a live frame, not a picture.

- **Add app view** in the bottom bar asks for a page from your pages list and a device.
- **Add to board** in the page editor bar, in the Play bar and on a step of a Flow adds the view you are looking at: route, device, scroll and, from Play, the steps done since Play started (a new address resets them). From a Flow step the view replays the flow up to that step. Pick a board or New board; a toast with **Open** takes you to the new view. In the chat layout, open the menu on the page tab and choose **add to board**.
- **Use the app** lets you click inside the view like in Play. **Save this state** records the steps, and **Reset** goes back to the saved state.
- The state lives in its own file under the board: route, device, scroll (the page and inner scrollers) and steps (click, fill, select, hover).
- While a view replays its steps, the last picture stays on screen.
- A view you have not selected, hovered or started using rests: its animations pause and its animation frames hold, so a board with nothing moving costs almost no CPU. It wakes the moment you touch it. Every view rests while you pan or zoom.
- If a step cannot run because the app changed, the view names that step and keeps the last good picture.
- A step that submits a form, or whose label deletes or pays, is never replayed by itself. The view stops before it and offers **Run it**.
- Replay works with the `feega-source-map` plugin your project already has. On Vite projects Feega runs its own bridge in place of the plugin's, so there is nothing to update.
- Double-click a view to edit inside it: click an element and change its text or colour in the right bar. The change is written to your source. Other views of the same page update and keep their own state. An edit follows the width of the view you made it in, so a phone view writes a phone breakpoint.

## Prototype directions

Choose **Show me ideas** in the page menu (or ask your agent for directions on a page or a new screen) to open a prototype board. For an existing page, the board places the live page (**Now**) beside each direction while the agent draws it.

- Each direction shows its state (`waiting`, `drawing…`, `ready`, `broken`, `in the project`, `discarded`, `gone`) and a one-line idea underneath.
- Page directions run as live [page variants](/editing/page-variants/), leaving your project files untouched until you choose one. Frame directions are fixed-size graphic frames for something with no page yet.
- Select a direction in the bar at the top of the board to see **Before and after** against **Now**, **Compare with…** another finished direction (side by side or with the slider), **Mix…** two directions, **Open in the editor**, **Bring into the project** (or **Ask to build it** for a frame), or **Undo** an accepted direction.

Agents drive prototype boards with `feega_prototype` (`start`, `add`, `write`, `ready`, `broken`, `list`).

## Agents

Agents work on boards through the `feega_boards` tool, with no editor needed for reading and writing:

- `list` and `read` return the boards with every item, its position, size, author and content.
- `create` makes a board. `add` puts a text, doc, link, image, shape or connector on it, at a position you choose, beside the items you name with `nextTo`, or under the existing items. A new item never lands on top of another one. `update` changes content or position. `remove` deletes items and their files. A shape item stores its shape, title, text, fill and, for a table, rows; a connector stores its two ends, route, label and arrows, and an end may name an item id so the line follows it.
- Each view's last picture and layers are kept in the project's cache outside git, so a board shows its views at once after a restart. Double-click a view's name, on the canvas or in the layers tree, to rename it.
- `add_view` and `update_view` create and change an app view: route, device (phone, tablet, laptop, desktop), scroll in pixels or to the element with a given text, steps and name. The answer names every step that is held back because it submits a form or deletes; a step that cannot run is named in the screenshot answer.
- `component_add` puts a component on the board with its variants. `component_set` changes its variants or width.
- `screenshot` opens a board, or one item, in the running editor and returns a picture of it. App views are drawn as they look in the editor, in their saved state.

Boards never ask you to start the app. When the app stops while a board is open, the views keep their last pictures and the layers keep their rows. When the app is back, they load again by themselves. With the chat docked in a narrow window the right bar gives way; the sidebar button in the top bar (or `⌘\`) opens it again.

Items an agent adds show its name as the author, and the answer gives a link to each. In a chat, a link to a board or to one item opens that board, with the item selected.
