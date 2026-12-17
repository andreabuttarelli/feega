---
title: Flows and review
description: See how your pages link together, comment on a page or element, send a comment to your agent and keep decisions as design rules.
sidebar:
  order: 27
---

## Flows

Flows is the first view when the editor opens. The editor reopens on the mode you left it in, and the single page editor is one click away on Design in the mode rail.

Choose Flows in the mode rail at the far left, below Design, press `G` when you are not typing, or choose Show in flows from the right-click menu. `G` switches between Design and Flows. Every page of the project is one desktop card, and an arrow joins two pages when one links to the other.

The Flows page shows recorded flows only, not every page. Each flow is a panel with an id and its name, such as `F1 Sign up`, and its screens run left to right with the step under each card. Arrows are thin and grey and carry the step that leads to the next screen. The top bar has a Phone and Desktop switch that picks which flows to show by the size they were recorded at, a legend of step results (Passed, Broken, Not run) and the zoom buttons with the zoom percentage. A project with no recorded flow shows a short note and Record a flow.

Page problems moved to the Pages list in the left bar: a page with problems carries a count badge, a click on it opens the first problem, and With problems shows only those pages.

The page cards, arrows and states described from here on apply to the page view, not to the Flows page.

Pages sit in columns by how far they are from the home page: the home page first, then the pages it links to, then the pages those link to, so arrows run left to right. Pages nothing links to are in the last column. Hover a page name to show tablet and phone cards for that page. Click any element inside a frame to select it: it is outlined on the frame, with its name and parents above it as in the single page editor, and the canvas does not move. Hovering an element outlines it. Drag from anywhere, including over a frame, to pan the canvas; a press that moves less than a few pixels is a click. The chat stays closed; when it is open, the element, its file and line, the route and the frame size are attached to it. The first click on a page that is still a snapshot makes it live and selects. Problems, states, branches and the Add flows hint are hidden until you turn on the details button in the toolbar. Right-click an element for the same menu as in Design, applied to that element on that page. Shift-click adds or removes elements, and `Esc` steps out of the elements, then the frame. Click a frame's name to select the whole frame. Drag a frame by its title to move it, drag a side or corner to resize it, and press Edit under it or double-click an empty part of it to open the page in the editor. The buttons on each frame add a tablet or phone frame or snap it to a size, or switch it between Viewport height and Full height (double-click its bottom edge does the same). Full height stretches the frame to the page's whole height so you see all of it live without scrolling, and only the frames it would cover move out of the way, by the least needed. Frames you moved keep their place until you press Tidy up. Pictures cover the full page, and a tall frame counts as one live page. `Delete` removes it, `Esc` deselects, and Tidy up in the toolbar puts every frame back in its place. Positions and sizes are saved in `.feega/flows/layout.json`.

Arrows come from a static scan of each page file, the script next to it and the layouts above it: `href`, `to`, `action` and `url` values, `goto(...)`, `push(...)`, `redirect(...)` and Markdown links that point to a path. A link to a dynamic page such as `/blog/hello` points to `/blog/[slug]`. Navigation calls count only when the path is a literal string.

An arrow starts at a dot on the element that holds the link, found through its source file and line. Hover the dot to outline that element and the page the arrow points to. When the element cannot be found, for example a `goto(...)` call or an element below the part of the page shown, the arrow starts at the edge of the card.

A link that sits in a shared layout, such as the main navigation, is drawn once as a dashed nav arrow with the number of pages that carry it. Click its dot to draw it from every page, and click again to fold it.

Two more ways in: right-click an element and choose Show in flows to land on the arrows that leave it, and click a comment pinned to a snapshot to land on that snapshot. A project without a recorded flow shows one button, Record your first flow. Saving a recording lands on its new row.

## Where you left it

Flows reopens as you left it, per project: the zoom and position (scroll or pinch to zoom, press `0` to fit), the tablet and phone cards you showed, the pages you opened or folded and the value you picked for a dynamic page. This holds when you switch to Design or CMS and back, and after you restart VS Code. The pictures on the cards are kept too, so they show at once and the live pages replace them as they load. A picture is taken again when a file of its page changes. Zoom to fit, or a project you never moved around in, starts fitted to all pages. The pictures are kept in the extension's storage, not in your project.

## States and branches under a page

Horizontal is navigation. Vertical, under a page, is what the page can become without changing its address. A chip on the page name, such as `3 states · 2 branches`, says what is under it. Click the chip to open that page, and click it again to fold it. Opening a chip zooms the canvas to that page and its tree, and folding it returns to the view you had. The expand all button in the zoom bar, or `E`, opens or folds every page and fits them all. A branch, such as a menu or a modal, opens on the same row as the card that led to it. Each card is numbered and says how it was reached, such as `1 Click 'Add'` and `2 Click 'New event'`, and an arrow leaves the clicked element for the next card. Branches of different triggers are separate rows, entered from the right of the page.

States come from your code: SvelteKit `+error.svelte` and `{#await}` blocks, Next `loading`, `error` and `not-found` files and `Suspense`, `{#each}` blocks with an `{:else}` branch, empty list checks and signed in or signed out gates. When the page uses a library Feega can switch, such as Clerk, TanStack Query or SWR, loading, empty, error and signed in or out states are drawn with that library.

A page that fetches its data needs no library. For loading, error and empty, Feega loads a hidden copy of the page and answers its data requests (`fetch`, `XMLHttpRequest`, SvelteKit `__data.json`, Next data requests) itself: a request that never finishes for loading, a 500 for error, and the real answer with its lists emptied for empty. This happens only in that hidden copy and never in the page you edit. If the page makes no data request, the state stays a labelled card with no picture. The not found card shows your not found page for the whole project, and says so.

Branches come from the page itself. Feega finds the buttons that open something, such as menus (`aria-expanded`, `aria-haspopup`), `<details>`, tabs and buttons that open a dialog, clicks each one in a hidden copy of the page, draws the result and puts the page back. Each result is a card under the page, with an arrow from the element that opened it. A submenu is one level further down, and no branch goes deeper. Links and form buttons are never clicked, and at most eight branches are drawn per page.

### Live states and branches

A state or branch card that is on screen is the real page, not a picture. Feega opens the page, repeats the path that led to the state, such as `Click 'Add'` then `Click 'New event'`, and holds the result open: clicking outside, losing focus or pressing `Escape` does not close it until you click inside the card. Loading, error and empty cards use the same data answers as their pictures. One click on an element inside selects it and, when the chat is open, attaches it, like on a page card. Cards off screen stay pictures, and a file change repeats the path, so the state survives your edits.

Each step is found by its source line first, then by role and accessible name, then by its text. After a file change Feega looks for branches again: new menus appear and removed ones disappear.

When a card cannot reach its state, it shows an alert naming the step, such as `button 'Add' not found` or `menu 'New event' no longer opens`, and never a half-opened state. The alert has `Update flow`, which finds the path again, and `Remove`. A count of broken flows, such as `2 broken flows`, sits at the top right of the canvas, and a click on it goes to the first.

### Before and after login

When a page redirects to the login page without a session, Flows splits into `Before login` and `After login`, with the login step as a labelled arrow between them, such as `Log in at /login`. Signed out cards run in a separate browser storage with no cookies, and signed in cards use the session from browser sign-in. Without a session, a card shows `Sign in to see this`, which opens that sign in. Or add a test account to `.env.example`, such as `TEST_USER_EMAIL` and `TEST_USER_PASSWORD`: Feega fills your login form with it in a hidden frame and keeps the session only in the open editor. Feega never types a password you did not put there.

## Problems

Flows checks every page for what is broken, without recording anything. The checks run in the live cards already on the canvas. A page with no live card is loaded once in a hidden phone-sized frame, one page at a time and only while the canvas is not moving.

Three things are checked:

- **Broken links.** Each link to the same site is requested from your dev server. A link is reported when the server answers 404 or 5xx, or does not answer. Links to other sites are not checked.
- **Errors.** Console errors, uncaught errors and unhandled promise rejections, images and scripts that fail to load, and `fetch` or `XMLHttpRequest` calls that answer 4xx or 5xx or never answer.
- **Phone problems.** In a phone-width page, a page that scrolls sideways, elements that stick out past the screen, and text cut off by a box with `overflow: hidden`. Menus waiting off screen, fixed elements, boxes that scroll and text with an ellipsis are left out.

Each page name on the canvas carries a badge with its number of problems, red when one is an error and orange when all are warnings. A page that was checked and has none shows a quiet check.

The Problems list sits at the top of the Flows list on the left. It lists the pages with problems, the page with most problems first. Click a page to see its problems, with the file and line of the element when Feega knows it. Click a problem to open that page in Design with the element selected; a phone problem opens at phone size. Fix with agent writes a prompt in the agent panel with the page, the problem and the file and line. It is not sent. Sort pages, in the Problems header, orders the Pages list by problems instead of by the canvas.

When you save a page file, that page is marked changed and checked again. The mark stays until you open one of its problems.

## Comments

Comments need a shared session. They anchor to an element or to a page.

- On an element: select it, then press `C` or click Comment. The comment keeps the file, line and selector of the element.
- On a page: in Flows, hover the page and click Comment next to its name. The comment is anchored to the top of the page file. Error pages such as 404 have no Comment button.

Visitors who can comment in a shared session can add and reply from the Comments tab. Only the person running Feega can resolve.

## Send to agent

Send to agent in the Comments tab gives your agent the comment, its replies, the file, line and column and the selector, in the agent panel. Copy for agent copies the same text.

## Save as design rule

When you resolve a comment, tick Save as design rule. Feega appends one line to `DESIGN.md` at the project root, creating the file if it is missing: the comment text and its file and line. The Add DESIGN.md check then passes.

## Recorded flows

A recorded flow is a storyboard of a real journey, such as onboarding. Click the record button in the bottom bar. Feega returns to the page in navigate mode and shows a bar with the number of steps. Use the page as a visitor would: click, open menus, type, submit a form. Feega notes each step and takes a picture of the screen once the page has stopped changing. Typing in password, email, phone and card fields is recorded with its value masked. Press Stop, name the flow and save it.

Each flow is a row on the canvas, left to right. Every snapshot has its step number and a label such as `Click 'Get started'` above it, and an arrow runs from the element that was used to the next snapshot. Click a snapshot to open its page in the preview.

Flows are plain files, so a team shares them through git: `.feega/flows/<name>.json` holds the steps (address, kind of action, source file and line of the element, label, position, picture) and `.feega/flows/<name>/01.webp` and the following files hold the pictures.

## Web pages from other apps

A journey often crosses apps: the landing on one dev server, the web app on another. In the Pages list, or beside the flows list, click **New page** and choose **Web page from URL**. Type an address or pick a dev server Feega found running:

- another local dev server, on any port (`localhost:4001`)
- a sibling app of the same workspace that is running
- any `https` page

Only `http` and `https` addresses are accepted. The page becomes a card with an **external** badge, has no source editing, and is kept with the project's Flows view.

Feega serves each added origin through its own local proxy, so the same tools work on it: click, type, record and replay. A link or redirect from your project to an added origin lands on that origin's card, and a recorded flow can start on one origin and finish on another. Arrows between cards of different origins are dashed.

Cookies of an added origin stay inside Feega, one jar per origin, and nothing is proxied that you did not add. A redirect to an address you did not add leaves the preview as usual.

## Replay a flow

Replay runs the recorded steps again in a hidden copy of your running app and refreshes the pictures. Click Replay next to a flow name to replay that flow.

Each step ends as passed, broken or not run. A broken step has a red outline, and hovering it shows why:

- `Element not found`: the element the step used is no longer on the page.
- `Reached /a instead of /b`: the step opened another address than the one recorded.
- `The page did not answer`: the hidden copy could not be drawn or reached.

The replay stops at the first broken step, and the steps after it stay not run. A flow row carries a badge: Passed, Broken, or Needs recheck. Results are kept until you close the editor.

When you save a change to a page a flow passes through, or to a file holding an element the flow clicked, that flow gets a Needs recheck badge, in the canvas and in the Flows list on the left. Nothing is replayed for you: the badge stays until you replay the flow.

Click a step to open its page in Design.

Sticky notes are free text on the canvas. Press `N`, double-click empty space, or use the note button in the bottom bar. Drag a note by its top edge, resize it from the bottom right corner, and click the round button to cycle its colour between neutral, orange and blue. Notes are saved in `.feega/flows/notes.json`.

## Menus on hover and click

Flows opens the dropdowns of a page for you: menus that open on click, nav items that open on hover (by style or by script), and the modals that a menu item opens. Each one is a card under the page, with an arrow from the element that opened it. Items that delete or sign out are never pressed.

Click a card, and the preview opens the page in that same state, replaying the hover and clicks that lead to it, and keeps it open so you can select and edit the dropdown.

## Comments on snapshots

In a shared session, press `C` (or the comment button in the canvas bar), then drag an area or click a point on a recorded step or a branch card. Write the comment; a numbered pin stays on the snapshot. Click the pin to open its thread. Sending it to your agent includes the step, the page URL, the area and the source file under it.
