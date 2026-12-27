# Lines ported

Source lines are the original TypeScript or Svelte without tests. Approximate.

| Piece | Modules | Source lines | Blood lines (tests included) | State |
|---|---|---|---|---|
| UI logic, batches 1-3 | 40 | 1870 | 7739 | done |
| UI logic, batches 4-7 | 74 | 6020 | | running |
| layers, pages, components, library | | not counted: partial screen | 781 | column layout, to move over the stage |

Totals to port: UI logic ~25000, state and browser ~13000, screens ~87000 (29000 logic), shared packages ~46000, local engine ~66000.
