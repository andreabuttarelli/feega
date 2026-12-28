# Verifica su macOS

28/12/2026. Mac mini M2 Pro, 32 GB, macOS 26, schermo a 60 Hz. Blood 0.0.23.

## Per l'altro agente

Chi verificava passa alla 0.12 di Feega: **da qui la verifica è tua**. Nessun file resta in modifica da parte nostra.

Da fare, in ordine:

1. **Linux e Windows: il pannello delle proprietà.** Su Mac le domande alle pagine passano da `feega/web/native-pages.js` e da `kRelay` in `pages_mac.m`. `pages_linux.c` e `pages_win.cpp` non hanno ancora quel passaggio: devono accettare `{ slot, post }` dal ponte, girarlo alla pagina con `fromHost: true`, e riportare i messaggi `feega:*` con `feegaPageSaid(slot, dati)`. Attenzione all'id `at-N` nella domanda di `__feegaAt`, altrimenti la risposta torna due volte.
2. **iOS e Android:** provare un messaggio più lungo di 4 KB e controllare che `send.js` sia caricato. Su desktop mancava e nessuna richiesta partiva.
3. **Linux in CI:** in `blood-native.yml` `-fgnu-inline-asm` viene spento da Blood, che aggiunge `-fno-gnu-inline-asm` dopo. Il passaggio che funziona toglie `-fno-gnu-inline-asm` dagli argomenti.
4. **Cartella dei dati:** la nativa di prova scrive nella cartella della Feega vera e registra `feega://`. Serve un nome suo. Per ora usare `FEEGA_USER_DATA` e `FEEGA_HOME`.
5. **La prima domanda appare due volte:** schermata iniziale, poi di nuovo dopo "Not now".
6. **Etichetta della selezione:** nella nativa il percorso lungo va su due righe e copre il titolo.

### Barre di padding e margine: ancora da correggere, chiesto due volte dall'utente

`canvas_spacing_draw` in `feega/src/canvas.blood` non segue le regole di dev (`inspect/src/webview/spacing-bars.ts`, `SpacingBars.svelte` e il punto in cui `PagesCanvas.svelte` le monta).

| Regola | Dev | Blood oggi |
|---|---|---|
| Quando appare qualcosa | Solo con un elemento selezionato, senza testo proprio, almeno 80 px a schermo per lato | Sempre |
| Fascia colorata | Solo con il puntatore sulla barra o mentre si trascina, con il valore scritto | Sempre accesa su tutti i lati |
| Padding a zero | Nessuna barra | Se gli stili sono a zero o non ancora arrivati, riprende `p.pad` e può disegnare lo stesso |
| Margine | Barra arancione trascinabile, anche negativo. Niente con `auto`, né ai lati se c'è `max-width` | Solo la fascia, mai la barra |
| Distanza fra elementi | Barra per flex e grid con almeno due figli | Assente |
| Trascinare | Anteprima dal vivo, una modifica al rilascio | Non si può |

Primo passo piccolo: togliere il ripiego su `p.pad`, aggiungere la soglia di 80 px e il testo proprio, accendere la fascia solo sotto il puntatore.

### La UI nativa è ancora molto indietro rispetto a dev

Detto dall'utente il 28/12. Sopra dev (`f630ac3`), sotto la nativa, stessa pagina e stessa finestra. Le tue modifiche in arrivo possono averne già chiuse alcune: rifare questo confronto dopo ogni unione.

| Punto | Dev | Nativa |
|---|---|---|
| Colonna della chat | Circa 340 px | Circa 240 px |
| Barra in alto | Scheda, più, share, publish, schermo intero | In più indietro, avanti, ricarica, livelli, campo dell'indirizzo fuori riga. Manca schermo intero |
| Angolo del canvas | Vuoto | Due icone e un "14" |
| Rail | Logo, progetto, account in fondo | Logo sotto i pulsanti della finestra, due più, puntini, menu, telefono |
| Chat | Solo il campo | Avviso arancione "Choose an agent" e riga del branch in fondo |
| Prima vista | Solo desktop, grande | Desktop, telefono e tablet, piccoli |
| Canvas | Punti, spazio attorno, segno dei problemi sul frame | Niente punti, bordo blu sempre acceso |
| Barra in basso | Tonda, staccata | Angoli chiari visibili dietro |
| Etichetta della selezione | Una riga | Due righe, copre il titolo |

![Dev sopra, nativa sotto](../ref/verify-macos/dev-vs-native.jpg)

## Corretto e unito

| Cosa | Causa |
|---|---|
| "Not now" riportava alla schermata iniziale | `.WelcomeNotNow` non chiudeva l'inizio con un progetto aperto |
| Il pannello mostrava sempre SiteHeader, con barre di padding false | La larghezza `100%` letta come 100 px |
| Nativa: publish, branch e agenti fermi su "Loading" | `send.js` non caricato nella pagina ponte |
| Nativa: messaggi tagliati | Casella di 512 byte, su Mac, Linux e Windows |
| Nativa Mac: la selezione non apriva il pannello | Le pagine native non sono iframe |

## Esito

| Cosa | Stato |
|---|---|
| Build web e nativa, `blood test` 235/235, test web 90/90 | funziona |
| Web: selezione, share, publish, menu, branch, livelli | funziona |
| Nativa: publish, branch, elenco agenti, selezione e pannello | funziona |
| Nativa: modificare un valore dal pannello e trovarlo nel codice | non provato |
| Nativa: mandare un messaggio in chat a un agente | non provato |
| Canvas in Safari vero | non provato, solo WebKit di Playwright |
| iOS su simulatore o iPhone | non provato |
| Android | non provato, nessun telefono né SDK |
| Tempo di avvio | non misurato |

Nel giro in WebKit è comparso una volta "Importing a module script failed". Causa non cercata.

## Canvas nativo, quattro viste della landing

| | Fotogrammi al secondo | Peggiore 5% |
|---|---|---|
| Spostare | 55,4 a 56,2 | 33,3 ms |
| Zoom | 55,4 a 58,8 | 33,3 ms |

Tre giri da 240 fotogrammi. Memoria dell'app 131 a 140 MB, senza i processi delle pagine e senza il motore.

![Selezione nella nativa](../ref/verify-macos/native-selection.jpg)

Nota: il motore dal codice sorgente richiede prima `npx svelte-kit sync`.
