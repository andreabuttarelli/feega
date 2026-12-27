# Prova su un file vero: Feega, `ChecksPanel.svelte`

Progetto finito: `test/fixtures/feega-checks-blood`. Screenshot web: `test/shots/feega-checks-420.png` e `-1100.png`.

## Numeri
- Svelte: 104 righe (circa 35 di script e markup, il resto CSS). Import: `../audit` (due enum e il tipo `Finding`).
- Gap: 5 (3 high, 2 low).
  - SB-003/004/005 (high): `Object.values(Severity)` non convertito, quindi il raggruppamento e **tutta la lista**, bottoni Fix compresi.
  - SB-001 (low): selettore `.group + .group`. SB-002 (low): `var(--ui-text)`, `var(--ui-text-sm)` (il CSS globale non viene letto convertendo un solo file).

## Cosa ha fatto il convertitore
Tipo `Finding` preso da `audit.ts`, `Props`, il testo di riepilogo (`$derived`), il contenitore, lo scheletro di `app` e del tema. Le schermate convertite mostravano solo il riepilogo e un segnaposto al posto della lista.

## Cosa è stato scritto a mano (righe nuove o modificate, contate con `diff`)
| File | Finale | A mano |
|---|---|---|
| checks_panel.blood | 68 | 44 |
| main.blood | 53 | 31 (dati di esempio, `onfix`) |
| theme.blood | 20 | 7 (colori da `theme.css`) |
| types.blood | 8 | 0 |
| Totale | 149 | 82 (circa 55%) |

Contando solo il componente: circa 65% a mano. La parte a mano è quella che conta (gruppi, righe, Fix).

## Differenze rimaste
- Niente `letter-spacing`; altezze di riga non confrontate.
- Il tema parte scuro (scelto a mano); i colori VS Code (`--vscode-*`) sono i valori di ripiego.
- `onfix` è simulato: l'app scrive `onfix(seo)` in fondo, non apre il correttore SEO.
- Il componente non ha tab, filtri o sezioni espandibili: solo gruppi e bottoni Fix.
- Nessun confronto affiancato con l'originale Svelte renderizzato.

## Verifiche
`check` passa su desktop, web e mobile. Su web: 4 bottoni Fix, il click manda `onfix(seo)`. Desktop e mobile non sono stati eseguiti.
