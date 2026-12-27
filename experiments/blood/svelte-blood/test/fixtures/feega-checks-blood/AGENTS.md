# Finishing this conversion

- Edit only `src/`. Never edit `build/` or `.svelte-blood/`.
- Read `HANDOFF.md`; fix `high` gaps first.
- Remove the `// SB-nnn` comment once the gap is solved.
- Run `npx svelte-blood check .` after each gap.

## Blood traps that matter
- No semicolons, no `+` on strings (use `"${x}"` or `s.push(t)`), `$$` is a literal dollar.
- Params are read borrows: `.clone()` to move a str, Vec or struct out of `s`/`p`; `for x in mut xs` to edit in place.
- Never read and write `s` in one call: copy into a `let` first, then `move` it.
- `vec[i]` traps out of range: guard with `i < v.len()`. Integer overflow and division by zero trap.
- Numbers from JavaScript are f64; print with `kit.num`, index with `kit.index`.
- No `as`: `x.to_u64()`. Literals may need a suffix: `1u64`.
- Widget keys must be unique among siblings.
- Shared code uses `kit.View<..>`; `sync` rewrites it per target. Do not name `ui.` in src.
- Every `State` derives `Eq, std.Json` (mobile saves it).
