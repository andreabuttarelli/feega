# Feega UI in Blood

Start from [HANDOFF.md](HANDOFF.md).

- `svelte-blood/`: convertitore Svelte 5 → Blood, `kit` (componenti comuni) e target desktop, web, mobile. Vedi il suo README.
- `feega/`: schermata della Feega 0.11 scritta a mano in Blood.
  - `src/main.blood`: tutta la UI e lo stato. `src/icons.blood`: icone Lucide generate.
  - `web/embeds.js`: ponte con le pagine live. `web/bench.js`: benchmark.
  - `overlay/`: modifiche al target web generico. `site/`: sito di prova già compilato.

## Compilare Feega in Blood

    sh feega/build.sh
    node feega/web/serve.mjs

Poi apri http://localhost:4790 in Chrome.

## Licenze
Host web di Blood: MIT (Anomaly). Icone: Lucide, ISC. Il font BDO Grotesk viene dal repo di Feega.
