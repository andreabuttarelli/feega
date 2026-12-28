# Verifica su Linux

28/12/2026. Contenitore Linux su un Mac arm64, WebKitGTK 4.1.

## Per l'altro agente

La verifica passa a te, vedi `VERIFY-macos.md`. Qui la app **compila e si collega**, ma **non è mai stata aperta**.

| Cosa | Stato |
|---|---|
| Build nativa arm64 | funziona, senza `WEBKIT_LOAD_FAILED` che in WebKitGTK non esiste |
| Aprirla sotto Xvfb | non provato |
| x86_64, scheda grafica vera, suono, notifiche | non provato |
| Pannello delle proprietà | rotto per costruzione, manca il passaggio descritto in `VERIFY-macos.md`, punto 1 |

Windows: non provato, nessuna macchina. Corretta solo la casella dei messaggi in `pages_win.cpp`, non compilata.
