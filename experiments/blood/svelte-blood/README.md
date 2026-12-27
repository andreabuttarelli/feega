# svelte-blood

Converte componenti Svelte 5 in codice Blood, con un solo backend UI (`kit/ui` sopra `pkg/ui`) per desktop, web e mobile (Venule). Quello che non sa convertire diventa un "gap" numerato: va finito a mano.

## Installare
Servono Node, Blood (`export PATH=/root/.blood/bin:$PATH`, o dove l'hai installato) e, per il mobile, `npx venule`.

    npm install

## Convertire

    node src/cli.mjs convert percorso/progetto-o-file.svelte --out mia-app

In `mia-app/`: `src/` (codice tuo, modificabile), `HANDOFF.md`, `AGENTS.md`. Se riconverti, i file modificati non vengono sovrascritti: il nuovo output va in `<file>.new`.

## Controllare

    node src/cli.mjs check mia-app     # i tre target, più i gap ancora aperti
    node src/cli.mjs report mia-app    # elenco dei gap, aperti e chiusi

## Eseguire

    node src/cli.mjs run mia-app --target desktop
    node src/cli.mjs run mia-app --target web       # server locale
    node src/cli.mjs run mia-app --target mobile    # venule dev
    node src/stage.mjs build mia-app web            # solo build

Il mobile richiede Xcode (macOS) o Android SDK e NDK; `npx venule doctor` dice cosa manca.

## Passare a un agente
Dai all'agente la cartella: legge `AGENTS.md` e `HANDOFF.md`, risolve prima i gap `high`, toglie il commento `// SB-nnn` e lancia `check`.

## Limiti
- Effetti, `async`/`fetch`, store, librerie esterne e API del browser vanno scritti a mano.
- Niente SVG/icone, transizioni, ombre, gradienti, posizionamento assoluto; le immagini mostrano il testo alternativo.
- Convertendo un singolo file non vengono letti i CSS globali.
- Esempio reale (`test/feega-checks.md`): su un pannello di 104 righe la lista principale è stata scritta a mano (circa il 55% del codice finale).
