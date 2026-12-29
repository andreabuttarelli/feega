---
title: Flows and review
description: See how your pages link together, comment on a page or element, send a comment to your agent and keep decisions as design rules.
sidebar:
  order: 27
---

## Flows

The editor opens on the page editor: the page you are on, laid out as desktop, tablet and phone frames on the canvas. Opening a page, or leaving a component, always returns there. Flows is the map of your screens and is one click away in the mode rail. Its left bar lists your flows with their state (passed, broken or not run) and a plus to record one, find them with your agent, or add flows for AI agents. With no flow yet, the canvas says what a flow is and offers Find my flows.

The map reads the links of SvelteKit and Next.js (app router) projects: pages, layouts, components, forms and redirects through route handlers. Click a state chip under a page name to fold out its states and branches.

Choose Flows in the mode rail at the far left, below Design, press `G` when you are not typing, or choose Show in flows from the right-click menu. `G` switches between Design and Flows.

The Flows page shows recorded flows only, not every page. Each flow is a panel with an id and its name, such as `F1 Sign up`, and its screens run left to right with the step under each card. Arrows are thin and grey and carry the step that leads to the next screen. The editor top bar, while Flows is open, has a Phone and Desktop switch that picks which flows to show by the size they were recorded at, a legend of step results (Passed, Broken, Not run) and a Record flow button. A project with no recorded flow shows a short note and Record a flow, with five faded example flows behind it (Sign up, Checkout, Onboarding, Settings, Search) that preview the layout. The same note and examples show on a device that has no flows, and while an agent adds flows each one replaces an example as soon as it is saved.

Page problems moved to the Pages list in the left bar: a page with problems carries a count badge, a click on it opens the first problem, and With problems shows only those pages.

Click a screen in a flow to open its page in Design. Right-click an element and choose Show in flows to see its page on its own, with the arrows that leave it. Arrows there come from a static scan of the page files: `href`, `to`, `action` and `url` values, `goto(...)`, `push(...)`, `redirect(...)` and Markdown links that point to a path.

## Where you left it

Flows reopens as you left it, per project: the zoom and position (scroll or pinch to zoom, press `0` to fit) and the Phone or Desktop choice. This holds when you switch to Design or CMS and back, and after you restart VS Code. The pictures on the cards are kept too, so they show at once and the live pages replace them as they load. A picture is taken again when a file of its page changes. Zoom to fit, or a project you never moved around in, starts fitted to all pages. The pictures are kept in the extension's storage, not in your project.

## States and branches under a page

Horizontal is navigation. Vertical, under a page, is what the page can become without changing its address. A chip on the page name, such as `3 states · 2 branches`, says what is under it. Click the chip to open that page, and click it again to fold it. Opening a chip zooms the canvas to that page and its tree, and folding it returns to the view you had. The expand all button in the zoom bar, or `E`, opens or folds every page and fits them all. A branch, such as a menu or a modal, opens on the same row as the card that led to it. Each card is numbered and says how it was reached, such as `1 Click 'Add'` and `2 Click 'New event'`, and an arrow leaves the clicked element for the next card. Branches of different triggers are separate rows, entered from the right of the page.

States come from your code: SvelteKit `+error.svelte` and `{#await}` blocks, Next `loading`, `error` and `not-found` files and `Suspense`, `{#each}` blocks with an `{:else}` branch, empty list checks, `loading` and `error` conditions and flags in the page and the files it imports, and signed in or signed out gates. When the page uses a library Feega can switch, such as Clerk, TanStack Query or SWR, loading, empty, error and signed in or out states are drawn with that library.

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

In the Pages list on the left, a page with problems carries a badge with its number of problems. Click the badge to open the first problem in Design with the element selected; a phone problem opens at phone size. With problems, above the list, shows only those pages.

When you save a page file, that page is marked changed and checked again. The mark stays until you open one of its problems.

## Journeys

In the chat layout the Flows tab has three views: Journeys, Pages and states, and Map. Journeys opens first. It draws your recorded flows step by step. Each picture is scrolled to the element the step uses, which carries a ring, and the arrow to the next step starts there. A branch is shown under the step it forks from. API and MCP steps are cards. The pictures are saved ones: opening the view does not load your pages.

Above the canvas, switch between People and Agents, and between Phone and Desktop when you recorded both, search pages and journeys and record a flow. The menu next to it asks your agent to find flows or takes the missing pictures. Needs attention lists broken journeys and agent findings, and is hidden when there are none. Each step says Passed, Broken with the reason, Needs recheck or Not run. When a retake or a check no longer finds a step's element, the step has no ring and says Needs recheck. A flow can be played and checked again, a picture retaken, and a new branch recorded from any step. Fix with Feego writes the request in the chat and does not send it. Click a picture to open its page.

## Pages and states

In the chat layout, Pages and states is one row per page and one column per state: normal, loading, empty, error and signed out. Feega reads the page, the files it imports and its server load. A cell shows a picture of the real state, or says `missing` when the page needs the state and nothing handles it. It stays blank when the page does not need it, such as loading on a page that loads nothing, or one the browser only shows once its data is there. `cannot be drawn` gives the reason, such as a state only the server decides, and `unknown` means Feega could not tell from the code. Only missing states are counted at the top.

Click a cell for a large picture, how it was drawn and the source file and line. Ask Feego writes the request in the chat and does not send it. A picture is taken when its row is on screen, and again when a file of that page changes. SvelteKit and Next.js (app router) projects are read.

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

A recorded flow is a storyboard of a real journey, such as onboarding. Click Record flow in the top bar. Feega returns to the page in navigate mode and shows a bar with the number of steps. Use the page as a visitor would: click, open menus, type, submit a form, hover a menu open, press Escape, Enter or the arrow keys, scroll inside a list or panel, drag a slider or carousel. If you start the dev server yourself with `feega-source-map` in its config, hovers, keys, inner scrolls and drags need a version newer than 0.2.0. Feega notes each step and takes a picture of the screen once the page has stopped changing. Typing in password, email, phone and card fields is recorded with its value masked. Press Stop, name the flow and save it.

Each flow is a row on the canvas, left to right. Every snapshot has its step number and a label such as `Click 'Get started'` above it, and an arrow runs from the element that was used to the next snapshot. That element has a thin blue ring and a dot on its edge, where the arrow starts. A step with no known element, such as opening a URL, starts its arrow at the edge of the card. The picture always shows the element. When it sits below the part of the page a snapshot shows, the flow gets its own step, `Scroll to 'Get started'`, with a small down arrow near the top of the snapshot, and the next snapshot is taken at that scroll position with the arrow starting from the element. A menu, tab or accordion the element hides in is a step of its own too, with its own snapshot. Check again scrolls and opens the same way, and adds a missing scroll or menu step to older flows the next time they run. Flows recorded before this keep working: Feega converts the element position they saved. Click a snapshot to open its page in the preview.

Flows are plain files, so a team shares them through git: `.feega/flows/<name>.json` holds the steps (address, kind of action, source file and line of the element, label, position, picture) and `.feega/flows/<name>/01.webp` and the following files hold the pictures.

A flow always has a picture on every step, and the picture must be a real image of the page: a file that is missing, empty, unreadable or one flat colour is not kept, and its card says **Needs picture** with a **Retake** button that takes only that step again. `feega_flow_save` fails while any step lacks a valid picture. When an agent creates one with `feega_flow_save`, Feega replays it and takes the pictures before the call returns. The flow shows on the map as soon as it is saved, and again with every picture as it is taken, so a flow fills in screen by screen. When a flow file without pictures lands in `.feega/flows`, for example written by an agent or pulled from git, Feega gives its steps their picture paths and replays it once to capture them.

## Branch a flow

A journey rarely has one road. Hover a snapshot and click **Branch from here** under it. Feega replays the flow up to that step in the preview, opens that state, and starts a recording. Do the other thing, such as opening Forgot password instead of signing in, press Stop and name the branch like any flow.

A branch is drawn inside the panel of its flow, in its own row below it. Its first snapshot sits in the column after the fork, and an elbow arrow comes out of the element you used on the fork snapshot. The panel grows with its branches.

A branch file stores only its own steps and the place it forks from, as `"from": { "flow": "login", "step": 1 }` in `.feega/flows/<name>.json`. Flows recorded before branches stay valid. A branch can fork from a main flow only: branching from a branch is refused for now.

Checking the main flow again runs the shared steps once, then every branch from its fork. If a shared step breaks, each branch shows `Broken at shared step N` and is not run again. Check again on a branch alone runs the shared steps up to the fork first.

## Web pages from other apps

A journey often crosses apps: the landing on one dev server, the web app on another. In the Pages list, click **New page** and choose **Web page from URL**. Type an address or pick a dev server Feega found running:

In the chat layout, open the menu on the page tab and choose **web pages**, **new page** or **SEO of this page**.

- another local dev server, on any port (`localhost:4001`)
- a sibling app of the same workspace that is running
- any `https` page

Only `http` and `https` addresses are accepted. The page becomes a card with an **external** badge, has no source editing, and is kept with the project's Flows view.

Feega serves each added origin through its own local proxy, so the same tools work on it: click, type, record and replay. A link or redirect from your project to an added origin lands on that origin's card, and a recorded flow can start on one origin and finish on another. Arrows between cards of different origins are dashed.

Cookies of an added origin stay inside Feega, one jar per origin, and nothing is proxied that you did not add. A redirect to an address you did not add leaves the preview as usual.

## Play a flow

**Play**, next to a flow name in the Journeys view, shows the saved pictures one step at a time: the pointer moves to the control and presses it, a scroll slides, typed text and pressed keys appear by the control, a drag follows its path, and the next screen comes in. It does not run your app, so it starts at once and works offline. Phone flows show a touch dot. Hover a snapshot and click **Play** to start from that step.

Under the picture: previous, play or pause, next, a bar with one dot per step (red when the step is broken) that you can click or drag, and the speed: 0.5x, 1x, 2x or 4x. Keys: Space plays and pauses, Left and Right move one step, Home and End jump, Esc closes. With reduced motion turned on in your system, the steps change without sliding.

## Check a flow again

Check again runs the recorded steps in a hidden copy of your running app and refreshes the pictures. Click **Check again** next to a flow name.

When the control a step clicks is hidden behind a menu button, as on a phone, the check opens that menu as its own step, with its own snapshot, and then clicks the control. It waits for a link or form to land on its page before it judges the step, and finds a clicked control by its name when the recorded element belongs to a component library. If the check is sent to your login page and the project has a test account in `.env.example`, Feega signs in with it and runs again. A password field is recorded masked, and the check types the test account password there. Without a test account the flow stays broken at the login step. Other masked fields, such as an email or a phone number, get a sample when there is no test account. When the browser refuses a form, the step is broken and names the field that is not valid.

A step that submits a form really sends it in your running app, every time the flow is checked. If you do not want that, tell the agent: it is told to remember it for the project and to end flows before the form is sent.

Each step ends as passed, broken or not run. A broken step has a red outline, and hovering it shows why:

- `Element not found`: the element the step used is no longer on the page.
- `Reached /a instead of /b`: the step opened another address than the one recorded.
- `The page did not answer`: the hidden copy could not be drawn or reached.
- `<address> is on another site and cannot be pictured`: Feega could not open a step's other site, with the reason after it, such as `No browser found. Install Chrome or Edge to picture pages on other sites.`

### Steps on another site

When a step is on another site, for example your landing linking to `https://app.example.com/login`, the check opens that address in a headless copy of Chrome or Edge, signed out, at the flow's device size, and keeps the picture as the step's picture. The step passes and carries an **external** mark. Feega never uses your own browser profile, only `http` and `https` addresses are opened, and a page that takes more than 30 seconds to load breaks the step. The check does not click inside the other site. If the next step is back on your app, the check carries on from there. Feega does not install a browser: it needs Chrome or Edge on the machine.

The check stops at the first broken step, and the steps after it stay not run. A flow row carries a badge: Passed, Broken, or Needs recheck. Results are kept until you close the editor.

When you save a change to a page a flow passes through, or to a file holding an element the flow clicked, that flow gets a Needs recheck badge and Feega checks it again for you in the background.

### Automatic check

Feega waits a second and a half after your last change, then runs again the flows that need a recheck, one at a time. A flow that goes stale again while it runs is cancelled and started over. Nothing runs while the dev server reloads or while you record a flow. A removed button a flow clicks turns that flow Broken, with the broken step and the reason.

When a flow that was passing breaks because of an edit, a small notice appears in the editor, in any view: `Flow 'Sign up' broke at step 2`, with a Show button that opens Flows on that flow. The notice clears by itself when the flow passes again.

Turn it off with the setting `feegaInspect.autoReplayFlows`, or Replay flows after edits in the editor settings. The badge then stays until you check the flow again.

Click a step to open its page in Design.

## Menus on hover and click

Flows opens the dropdowns of a page for you: menus that open on click, nav items that open on hover (by style or by script), and the modals that a menu item opens. Each one is a card under the page, with an arrow from the element that opened it. Items that delete or sign out are never pressed.

Click a card, and the preview opens the page in that same state, replaying the hover and clicks that lead to it, and keeps it open so you can select and edit the dropdown.
