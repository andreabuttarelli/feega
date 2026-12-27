const SHAPE = {
  effect: 'Do it in `on` as the reaction to a message (there are no effects in Blood). Send a startup message from the host if it must run at launch; declare services with `needs { .. }` and `provide` them at the root.',
  async: 'Run the I/O outside `draw` (a task owned by the host) and feed the result back as a new Msg variant carrying the data; `on` stores it in State.',
  type: 'Give the field a concrete type in State/Props (struct in types.blood) and replace the typed default.',
  expr: 'Write a small `fn` in the same namespace that takes `s`/`p` and returns the value, and use it where the default is.',
  event: 'Add a Msg variant, send it with `wrap(..)` from the control, handle it in `on`.',
  component: 'Write a `draw` for the missing part with `kit.*` (or a new namespace like the other components) and replace the `kit.todo`.',
  style: 'Adjust the `kit.Style` fields; if kit cannot express it, leave the design difference.',
  asset: 'Use an image or a text label; `pkg/ui` needs decoded pixels.',
  state: 'Move the state into the owner of the list (a field on the item struct) and pass the value and messages down.',
  route: 'Add the route to `app.draw` and the Go handling in main.blood.',
};
const order = (g) => (g.severity === 'high' ? 0 : 1);

export function handoff(gaps) {
  const list = [...gaps].sort((a, b) => order(a) - order(b));
  const count = gaps.filter((g) => g.severity === 'high').length;
  return `# Handoff\n\n${gaps.length} gaps: ${count} high, ${gaps.length - count} low. High ones change behaviour.\n\n` + list.map((g) =>
    `## ${g.id} [${g.severity}] ${g.kind}: ${g.note}\n\n- Source: \`${g.file}:${g.line}\`\n- Where: \`${g.blood}\` (search for \`${g.id}\`)\n- Suggested shape: ${SHAPE[g.kind] ?? SHAPE.expr}\n\n\`\`\`svelte\n${g.source.replace(/```/g, "'''")}\n\`\`\`\n`).join('\n');
}

export const AGENTS = `# Finishing this conversion

- Edit only \`src/\`. Never edit \`build/\` or \`.svelte-blood/\`.
- Read \`HANDOFF.md\`; fix \`high\` gaps first.
- Remove the \`// SB-nnn\` comment once the gap is solved.
- Run \`npx svelte-blood check .\` after each gap.

## Blood traps that matter
- No semicolons, no \`+\` on strings (use \`"\${x}"\` or \`s.push(t)\`), \`$$\` is a literal dollar.
- Params are read borrows: \`.clone()\` to move a str, Vec or struct out of \`s\`/\`p\`; \`for x in mut xs\` to edit in place.
- Never read and write \`s\` in one call: copy into a \`let\` first, then \`move\` it.
- \`vec[i]\` traps out of range: guard with \`i < v.len()\`. Integer overflow and division by zero trap.
- Numbers from JavaScript are f64; print with \`kit.num\`, index with \`kit.index\`.
- No \`as\`: \`x.to_u64()\`. Literals may need a suffix: \`1u64\`.
- Widget keys must be unique among siblings.
- Shared code uses \`kit.View<..>\`; \`sync\` rewrites it per target. Do not name \`ui.\` in src.
- Every \`State\` derives \`Eq, std.Json\` (mobile saves it).
`;
