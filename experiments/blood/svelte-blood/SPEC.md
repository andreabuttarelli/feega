# svelte-blood: internal spec
Converts Svelte 5 components to Blood code over `kit`. Never approximate silently: anything unsupported becomes a numbered gap.
Env: `export PATH=/root/.blood/bin:$PATH`. Blood docs: … std signatures: ~/.blood/toolchains/v0.0.23/share/skill/std.sig (grep it, never read it whole). kit API: kit/ui/{base,view}.blood (one backend over pkg/ui for desktop, web and mobile). Working hand-written app: test/fixtures/kit-demo.blood.

## Layout of an output project (`--out DIR`)
- `src/*.blood`: SHARED app code, editable by people and agents, all in package `app`. Uses the type name `kit.View<...>`.
- `.svelte-blood/manifest.json`: `{files:{path:sha256 of what was generated}, gaps:[...], routes:[...]}`. On re-run, a src file whose hash differs from the manifest was edited: do not overwrite it, write `<file>.new` beside it and say so.
- `HANDOFF.md`, `AGENTS.md`.
- `build/{desktop,web,mobile}/`: staged by `sync`, never edited. Staging copies kit/ui/*.blood + src/*.blood into one package and replaces `kit.View<` with `ui.View<` in src files; the mobile build runs it on Venule, which saves app.State (so every State derives std.Json). Blood has no type aliases, this is the only difference.

## Codegen contract (src)
One namespace per component: `src/lib/TodoItem.svelte` -> `todo_item.blood`, `namespace app.todo_item`. Each has:
```
@derive(Eq, std.Json) pub struct State { ... }            // $state fields, defaults from initialisers
pub struct Props { ... }                                   // data props from $props(), with defaults
@derive(Eq) pub enum Msg { E0, E1 { i: u64 }, OutOnpick(str), Child0(app.badge.Msg), Child1 { i: u64, m: app.row.Msg } }
pub fn on(mut s: State, p: Props, move msg: Msg)
pub fn draw<M: std.Clone + std.Storable>(s: State, p: Props, th: app.theme.Theme, mut v: kit.View<M>, wrap: |move Msg| -> M, children: |mut kit.View<M>| -> ()) { ... }
```
`std.Clone + std.Storable` on M is required (otherwise `view_escapes`). `children` only if the component renders children. Events: `wrap(.E0)`. Omit State/Props/Msg params never; empty structs are fine (`pub struct Props {}`).
- Handler bodies become match arms in `on`. A handler inside `{#each}` carries the captured data: if the each source is a direct state path (`items`), carry the index and rewrite `item` to `s.items[i]` (so mutation works; guard `if i < s.items.len()`); if the source is derived, carry a clone of the item.
- Callback props (`onpick`) become `Out*` messages: the child's `on` ignores them; the parent's `on` matches them first, else calls `child.on(mut s.child0, props, move m)`.
- Child component instance outside an each: its State is a field of the parent State (`child0`). Inside an each: allowed only if the child has no state (pass `Child.State {}`), else a gap.
- `$derived` -> `fn d_name(s: State, p: Props) -> T`. Local functions -> `fn f_name(mut s: State or s: State, p: Props, args) -> T`.
- `app` namespace (`main.blood`): State { dark: bool, route: str, pages... }, Msg, `pub fn on(mut s: State, move msg: Msg)`, `pub fn draw(s: State, mut v: kit.View<Msg>)`. With SvelteKit routes: one page per `+page.svelte`, wrapped in its `+layout.svelte`; internal `<a href="/x">` sends a Go message up as `OutGo(str)`.
- `theme.blood`, `namespace app.theme`: `Theme` struct of kit.Color fields from `:root`/`@theme` custom properties that parse as colours, `pub fn theme(dark: bool) -> Theme` with `.dark`/`prefers-color-scheme: dark` overrides. Always also has `dark: bool`, `fg`, `bg`.
- Types: number -> f64, string (and string-literal unions) -> str, boolean -> bool, T[] -> Vec<T>, `T | null/undefined` and `?:` -> Option<T>, interface/type object -> struct `@derive(Eq, std.Json)`. JS number text: `kit.num(x)`; indexing: `kit.index`; `.length` -> `.len().to_f64()`. Use kit.slice/concat/parse/reversed.
- Text and keys: `kit.text(mut v, "t3", ...)`; keys unique among siblings, in each `"${i}"`, or the each key.
- Use `.clone()` when moving out of borrowed state (str, Vec, structs).
## Styles
Resolve statically, in cascade order: scoped `<style>` rules (tag, class, compound, descendant/child selectors, `:hover` -> hover_bg), then Tailwind utilities (v3/v4 names, arbitrary values `[12px]`, `[#hex]`), then inline `style`. Inherited text properties (colour, size, weight, line, text-align, mono) are resolved down the tree. HTML defaults: h1..h6, p (no default margins), button, strong, code.
Conditional styles (`class:x={c}`, ternaries in class, `sm: md: lg:` via `kit.width(mut v) >= N`, `dark:` via `th.dark`, dynamic `style:width`) become overlays: `let st = if c { kit.Style { ..., ..st0 } } else { st0 }`.
Sizes: child of a column -> `.Fill` width when align is stretch, otherwise `.Auto`; child of a row -> `.Auto` unless flex-1/grow/w-full -> `.Fill`. Plain block with only text and inline children -> one text when they have no own style, otherwise a row. `grid grid-cols-N` -> kit.grid. `overflow-auto/scroll` -> kit.scroll. `ml-auto`/`mr-auto` in a row -> kit.grow. `mx-auto` -> center.
Elements: input text/search/email/password/number, textarea -> kit.field; checkbox -> kit.check; select with static options -> kit.choice; img -> kit.image; button -> kit.button if only text, else kit.tap; `a` -> tap. hidden/`display:none` -> skipped.
Not representable (position absolute/fixed, transforms, transitions, gradients, shadows, % other than 100, svg, icons) -> gap of kind `style` or `asset` (severity `low`), node still drawn.
## Gaps
`{id:"SB-001", kind: effect|async|type|expr|event|component|style|asset|state|route, severity: high|low, file, line, source, note, blood: "file:line or function"}`. In code: `// SB-001: note` at the spot; for a missing visual component `kit.todo(mut v, key, "SB-001 Name")` and still draw its children; for an expression a typed default (`""`, `0.0`, `false`). For a handler: the arm stays, does the convertible statements before the gap, and has the comment. Generated code must ALWAYS pass `blood check`.
