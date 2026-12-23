# Figma components

Importing from Figma brings real components, not flattened markup. Tokens import and layer paste stay.

## Status
- Core: `packages/figma-components`, framework free, no app imports. Reads the Figma REST file JSON
  into a tree that keeps components, emits React (tsx) and Svelte 5, matches existing components.
- Host: `inspect/src/host/figma-components.ts`, behind `feegaInspect.figmaComponents` (default off).
  Not yet reachable from a command or the UI.

## The tree
`DesignComponent`: props (variant, boolean, text, swap), variants (axis values + root box), nodes
(box, text, instance with overrides and swaps, slot). Values keep a token reference next to the literal
(`{ literal, ref }`). #4361 adds a design tree for paste and Penpot (box, text, vector, decls). Ours uses
the same `[property, value]` declaration shape, so a Penpot reader can produce `DesignComponent` later.

## What depends on the Figma plan
- File read (`GET /v1/files/:key`): components, component sets, properties, styles. Any plan, with a token.
- Variables (`boundVariables` names): Variables REST API, Enterprise only. Without it a bound value
  falls back to its fill style name, then to the literal. Resolved by `VariableNames` input.
- Library components used but defined in another file: only readable if that file is shared with the token.

## Rules
- Variant axes become typed props. `State` (hover, pressed, focus, disabled) becomes CSS states.
- Text, boolean and instance-swap properties become props; a swap is a slot (React node, Svelte snippet).
- A value equal to a project token, or bound to a variable or style with a matching name, uses the token.
- Scoped CSS by default, Tailwind utilities when the project uses it. Auto layout becomes flex;
  absolute positions only where the frame has none (reported as a warning).
- Same role or name as an existing component: proposed as Link, never duplicated. Links live in
  `.feega/figma-links.json` and instances then emit `<Button variant="primary">`.
- Nothing from the file reaches code unescaped: names become identifiers, CSS goes through a property
  allowlist and strict values, paths and fonts are matched against patterns, text is a JSON literal.

## Boards
Each imported component becomes a component frame on a Board: the default variant as the frame, the other
variants as a grid beside it, instances shown where the source used them. The frame is bound to the
emitted file, so an edit in either place lands in the same source.

## UI steps
1. Import dialog (existing Figma import dialog, new Components tab): list found components with a
   preview, state "Add" or "Link to Button" per row, warnings listed under the row.
2. Review the files and `.feega` link changes as a diff, then apply and show the Board frames.

## The agent's role
Names (Figma layers named `Frame 12`), prop names, merging near-duplicate variants, choosing the
Link target when two project components fit, and cleaning up warnings (absolute layouts, detached
layers) as proposed edits the user accepts. The agent never writes without the review step.

## Order of PRs
1. Core package and host function behind the flag (this PR).
2. File fetch through the existing Figma connection, `Components` command in the extension, tokens
   read from the project's stylesheets.
3. Import dialog UI (separate PR, whole-window shots).
4. Boards component frames.
5. Agent tools for names and clean up.
6. Penpot reader feeding the same tree, after #4361 lands.
