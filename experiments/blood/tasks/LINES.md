# Lines ported

Source lines are the original TypeScript or Svelte without tests. Approximate.

| Piece | Modules | Source lines | Blood lines (tests included) | State |
|---|---|---|---|---|
| UI logic, batches 1-3 | 40 | 1870 | 7739 | done |
| UI logic, batch 5 | 15 | 1162 | | done |
| UI logic, batch 7 | 20 | 1165 | | done |
| UI logic, batch 6 | 16 | 1164 | | done |
| UI logic, batch 4 | 23 | 2529 | | done |
| layers, pages, components, library | | not counted: partial screen | 781 | column layout, to move over the stage |
| screens and links, feega/src | | not counted | 8128 | partial |
| Android host (packaging) | 1 | not counted | 78 (host about 1900 C/Java/sh lines) | done, reuses mobile*.blood |

| iOS networking, keychain, WebView, camera, photos | 16 | ~3200 | ~4600 | done; social OAuth and purchases excluded |

Logic package: 112 files, 36606 Blood lines with tests, 1199 tests.

| Web studio editor, admin stats/CRM, public share, OAuth consent | | ~3600 | ~3500 | done core; collections/SEO simplified |

Totals to port: UI logic ~25000, state and browser ~13000, screens ~87000 (29000 logic), shared packages ~46000, local engine ~66000.
