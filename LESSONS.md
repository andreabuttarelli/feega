# LESSONS

Lezioni imparate lavorando a questo repo: problemi veri, il segnale che li fa riconoscere, e la mossa che li risolve. Una sezione per tema. Una lezione nova entra qui nel commit che l'ha pagata.

## Agenti e adapter

### The app is alive and the computer stays offline after sleep
**Signal:** heartbeats stop at the moment the Mac slept, the process is up, one relay socket stays ESTABLISHED with no bytes. **Cause:** a request or a socket with no time limit waits forever, and everything queued behind it waits too. **Move:** every `hostApi` request has a limit, the relay socket is pinged (`socket-watch.ts`), a clock jump reconnects. In Bun, which runs the Mac app, `ws` ignores `handshakeTimeout` and `terminate()` on a connecting socket emits nothing, so time it yourself.

### A computer shows online and the phone still cannot reach it
**Signal:** the heartbeat is seconds old, the computer prints "connected", and the phone fails every time. **Cause:** the heartbeat goes to the web app, the phone goes through the relay. A `Close` frame marks the host's relay session closed forever, and versions before #4832 sent it whenever the link ended (remote access off, `feega host` stopped). The relay then answers 410 and the computer dropped that answer. **Move:** read the refusal status (Bun's `ws` has no `unexpected-response`, so `refusal.ts` asks again), give the computer a new address on 410. Reproduce with `relay/e2e/same-account.e2e.test.ts`.

### A new model is in the CLI, not in the adapter
**Signal:** a model exists (Opus 5.6) and the picker still says the old one. **Cause:** the model list and the `opus` alias come from the Claude Code that the adapter runs, which is the SDK's bundled copy unless `CLAUDE_CODE_EXECUTABLE` names another. The adapter pin and the bundled CLI move apart, and the exact id (`claude-opus-5-6`) works on old CLIs while the alias does not. **Move:** check with a raw ACP `session/new` which `configOptions` model values a given CLI reports (`own-claude-live.mts` shows the real path), prefer the user's own CLI through the env var in `acp-agents.ts`, and treat the bundled one as a fallback. Replacing the CLI file mid-turn (unlink, in-place write, remove) did not break a running turn on macOS.

### A direct chat with Claude edits files itself and never makes proposals
**Signal:** you chat with Claude in Feega, ask for a change, and Overview and the deck stay empty; or a test plan expects a proposal card from a chat turn. **Cause:** a direct chat with Claude runs Claude Code, which writes the files itself, so there is no variant and no proposal. Proposals come from two places only: `feega_proposal_create` (an agent offers a variant it made with `feega_variant_create` and `feega_variant_write`) and the agents that wake on their own (routines, signals, the data agent). **Move:** to get a proposal on screen without a real model, make it with `createVariant`, `writeOverride` and `saveProposal` (what `chat-route.ts` does), never by chatting. Every proposal keeps the file it began from (`base/` next to `files/` in the variant folder); accepting merges its change onto today's file, and a proposal on lines that changed since is refused with the card saying so.

### A test team without the Developer gets the Developer back
**Signal:** you write `.feega/agents/*.md` for three agents and the Designer still messages `developer`. **Cause:** `withTeam` adds every missing default agent until `.feega/agents/.team` exists. **Move:** write the empty `.team` file next to the agent files before opening the project.

### A `git add` that excludes a path the project ignores fails the whole add
**Signal:** every agent run in a worktree ends Failed with "The following paths are ignored by one of your .gitignore files: .feega" and its worktree stays. **Cause:** `git add -A -- . ':(exclude).feega/skills-proposed'` treats the excluded path as one you named, and refuses it when `.gitignore` (the project's, a parent's, the global one) ignores it. **Move:** add with `.` only, then `git reset -q -- <links>` the shared links; list ignored files per folder that holds a link, or the folder hides the agent's own ignored file.

### "The agent supervisor stopped" on reopening a chat nobody touched
**Signal:** reopen the app after a minute or more and a healthy idle chat shows the error with Retry; an in-process test never reproduces it. **Cause:** the supervisor ends itself 60 s after the editor left. A reopen that finds its pid still alive (a slow or frozen process: sleep, App Nap) connects, and the supervisor closes the socket before the greeting. **Move:** reproduce with a real child process stopped with SIGSTOP across its linger time. A socket closed before the greeting attaches again; one closed while no turn runs says nothing and the next message starts the agent with its conversation; only a turn that was cut shows the error.

### An error saved in a chat outlives the fix that stopped writing it
**Signal:** after a fix the error still shows in old chats, one more copy at each opening (39 in a row). **Cause:** the transcript keeps what `deliver` wrote; the fix only stops new writes. **Move:** clean on load with `reopened` in `transcript.ts` (the one place `ai-chat` loads records), keep one plain "This answer was interrupted" only when the turn was cut, and test with a made-up chat of the same shape, never the real one.

### A run file whose pid is alive is not proof of a supervisor
**Signal:** a chat can never start; "the agent supervisor did not start" after 20 s. **Cause:** the pid was reused by another process, so the run counts as live but nothing listens on the socket. **Move:** when a live-looking run does not answer within the ready time, erase its files and start a new supervisor.

## Ambiente e worktree

### Un bundle esbuild che arriva a `react-docgen` muore su `@babel/preset-typescript`
Segnale: `npm run dev` in `desktop/` (o la build di `inspect/`/`npx/`) cade con `Could not resolve
"@babel/preset-typescript/package.json"` da `@babel/core/lib/config/files/module-types.js`. `@babel/core`
lo richiede solo per i config `.cts`, ma esbuild lo segue. Mossa: `'@babel/preset-*'` negli `external`
di ogni bundle che importa `packages/source-map/src/component-props.ts`; le PR verso dev non hanno CI,
quindi prova `node desktop/build.mjs` prima del merge.

### Un nuovo `ToView` senza riga in `App.svelte` non arriva alla UI
Segnale: la suite verde, il host posta il messaggio, la webview non disegna nulla (la coda dei messaggi
non mostrava i bolle). La tabella dei gestori in `App.svelte` ignora in silenzio un tipo che non conosce.
Mossa: ogni `ToView` nuovo ha una riga nella tabella di `App.svelte` e in `view-filter.ts`; solo uno
screenshot del harness (`inspect/test/*-shots.mts`) lo prende.

### Un pacchetto nuovo in `packages/` senza lockfile rompe `npm ci` per tutti
Segnale: dopo un pull, `npm ci` muore con `EUSAGE` e `Missing: @feega/<nome>@0.0.0 from lock file`.
Il workspace `packages/*` raccoglie la cartella nuova, il lockfile no. Mossa: nella stessa PR che
aggiunge il pacchetto, `npm install --package-lock-only` e commit di `package-lock.json`; verifica con
`npm ci --dry-run`.

### `corepack pnpm` senza versione fissata muore in `verifySignature`
Segnale: l'install di un progetto pnpm cade con uno stack di `corepack.cjs` (`fetchLatestStableVersion`
→ `verifySignature`) invece che con un errore di pnpm. Corepack vecchio non conosce le chiavi
correnti del registro quando deve scoprire l'ultima versione da solo. Mossa: per un gestore senza
versione (`['pnpm']`) prima `npx -y pnpm@latest`, corepack solo se npx manca; con la versione fissata
in `packageManager` corepack resta valido. Un app lanciato dal Dock ha solo `/usr/bin:/bin`: i bin
noti (Homebrew, `PNPM_HOME`, bun, nvm) li aggiunge `withToolBins`, non la shell di login da sola.

### Un `node_modules` collegato a un altro worktree risolve `@feega/*` nel worktree sbagliato
Segnale: `Failed to load url @feega/site-text/kinds` in un worktree nuovo, con il pacchetto che nel
tuo albero esiste; `ls -la node_modules/@feega` mostra link relativi o assoluti verso un altro
worktree. Mossa: `node_modules` reale nel worktree, con un link per ogni voce del principale tranne
`@feega`, e `@feega/*` ricreato con link ai `packages/*` del worktree stesso.

### `vitest` risolve `svelte` per il server: i test dei componenti stanno in un progetto a parte
Segnale: `mount is not a function` o `lifecycle_outside_component` montando un componente in jsdom.
Mossa: i test `*.dom.test.ts` girano nel progetto `vitest.dom.config.ts` (condizione `browser`,
jsdom), registrato in `vitest.workspace.ts`; mettere la condizione `browser` nel progetto principale
rompe i test di rendering server.

### Un override d'ambiente per i timeout nasconde i timeout per tipo
Segnale: il relay legge i tempi dalla tabella `AGENT_RULES`, ma un test con `ASK_TIMEOUT_MS` fisso
passa lo stesso anche se tutti i tipi hanno lo stesso limite. Mossa: l'override è una scala
(`ASK_TIMEOUT_SCALE`) che moltiplica il tempo di ogni tipo, così il test distingue uno screenshot da
una selezione. E i test di `inspect/` si lanciano dalla radice del repo (`npx vitest run inspect/...`),
non da `inspect/`: lì manca `src/test/no-live-supabase.ts`.

### `context.route` di Playwright non intercetta i salti di un redirect
Segnale: una route che rimappa un'origine non scatta quando ci si arriva con un 302 (il ritorno da
un provider OAuth), e la pagina finisce sull'origine originale. Mossa: nel fixture far arrivare la
navigazione da un clic (pagina di consenso con link), non da un 302; il desktop usa
`webRequest.onBeforeRequest`, che i redirect li vede.

### OAuth inside the preview blanks the editor
**Signal:** signing in with a provider from the preview turns the VS Code, Cursor or Windsurf panel
white, and it stays that way. **Cause:** the iframe follows the redirect to the provider.
`X-Frame-Options` / `frame-ancestors` and the panel `frame-src` then paint nothing. **Move:** a document redirect off the app stays on the preview. The browser is sent to the
app’s own origin, so the provider still uses the redirect URL the app already allows. The PKCE
cookie is set in that browser, not in the preview. When the browser’s cookies for that host change,
they are copied into the preview and the editor is brought forward. Do not add a Feega port to the
provider allow list. If the cookie store cannot be read, the preview stays on the sign-in page.

### Spostare nel DOM un nodo che contiene un iframe lo ricarica vuoto
Segnale: la preview motion montata altrove (dentro un nodo della tela) resta nera, la timeline
scorre, nessun errore in console. Mossa: non riparentare il player; ancorarlo sopra il bersaglio
con posizione calcolata a ogni frame (`anchoredTo` in `inline-stage.svelte.ts`). Un'asserzione
sui pixel accesi al centro del player (non sul riquadro intero: i bordi ingannano) lo prende.

### Un `vite dev` lasciato acceso serve moduli vecchi a Playwright
Segnale: un giro Playwright verde (o rosso) che non cambia dopo un edit; un `console.log` appena
aggiunto non compare; il CSS servito (`?svelte&type=style`) non contiene la regola nuova. Mossa:
riavviare il dev server della propria porta prima di ogni giro e2e che deve vedere un edit; un
verde ottenuto prima del riavvio non vale.

### Un test che confronta dati compressi con quelli ricostruiti è rosso su un'altra versione di Node
Segnale: `expected '7L3Jj…' to be '7L3Lj…'` solo in CI, sui dati dei plugin icone (`PACKED`). Lo
stesso input dà byte diversi con zlib o con l'ordine delle chiavi di un'altra versione. Mossa:
confrontare i dati decompressi (`unpack(PACKED)` contro la funzione che li produce), mai la
stringa compressa.

### Verde in locale, rosso in CI: una chiave del `.env` sceglie il ramo
Il `.env` copiato nel worktree porta chiavi (es. `EXA_API_KEY`) che la CI non ha: in locale il
codice prende un altro ramo e i mock del test non vengono mai toccati. Segnale: `No "X" export is
defined on the mock` solo in CI. Mossa: rilanciare il test con la variabile vuota
(`EXA_API_KEY= npx vitest run …`), e costruire i client dei provider al primo uso, non alla
creazione dei tool.

### I tempi di idratazione misurati in dev non dicono niente
In dev Vite serve centinaia di moduli non raggruppati e compila le pagine alla prima richiesta:
la tela «idrata» in secondi anche quando in produzione ci mette mezzo secondo, e un taglio di
100 KB non si vede. Segnale: numeri che cambiano del doppio fra due giri identici, e un `jsFiles`
nell'ordine delle centinaia. Mossa: `npx vite build` e `npx vite preview --port 4180` (mai sulla
5173 di chi lavora), poi Playwright con la cache disabilitata via CDP; per il dispositivo medio,
`Emulation.setCPUThrottlingRate` 4 e rete Fast 4G. L'idratazione si legge da un bottone che ha
i gestori di Svelte 5 (proprietà `Symbol` sull'elemento), non da `networkidle`. E una build in
background va interrogata a intervalli brevi: aspettarla ferma oltre dieci minuti fa uccidere la
sessione dal watchdog.

### Il worktree nuovo ha bisogno di `npm ci` — e ancora dopo ogni rebase su dev
Un worktree parte senza `node_modules`, e `vite.config.ts` muore subito (`Cannot find package '@sentry/sveltekit'`). Ma il caso insidioso è l'altro: dopo aver ribasato su dev che ha accolto PR nuove, il `node_modules` installato col vecchio lockfile produce guasti **deterministici e fuori posto** — v. `extractUserText is not a function` in un test di immagini: il codice era giusto, le dipendenze vecchie. Segnale: un errore `X is not a function` su codice mai toccato, in un worktree ribasato. Mossa: `npm ci` nel worktree, sempre, dopo il rebase.

**E il worktree nuovo non ha nemmeno `.env`: `hooks.server.test.ts` fallisce da solo.** Con
`node_modules` a posto resta un rosso che sembra tuo: `TypeError: Invalid URL` all'import, un file
solo, in un test che la tua modifica non sfiora. Non è una regressione — è una variabile
d'ambiente che manca, e il checkout principale ce l'ha. Segnale: quel test è l'UNICO rosso su
~7.300 passati, e passa nel checkout principale. Mossa: rilancialo nel checkout principale prima
di indagare; se lì è verde, è l'ambiente, non il tuo diff. Ha già fatto perdere tempo a due
agenti lo stesso giorno.

**E prima di credere a un rosso locale, guarda la CI.** Lo stesso `extractUserText`/
`extractUserImages` è tornato il 4/9 su `dev`: quei simboli non erano codice nostro ma una patch
`patch-package`, tolta perché non applicava più alla versione installata. In locale i test
falliscono davvero; **sulla CI passano** (verificato nel log della run, non dedotto). Segnale: un
rosso locale su file che nessuna PR ha toccato, mentre la CI è verde. Mossa: leggere il log della
CI PRIMA di cancellare il test — il soggetto è vivo, è l'installazione locale a essere fuori
posto, e cancellarlo butta via copertura che funziona.

### Il worktree nuovo ha bisogno anche del `.env`
Dopo il `npm ci` la suite parte ma cade su 40+ test con `SUPABASE_SERVICE_ROLE_KEY not configured`: Vitest carica l'env dal `.env` del worktree, che non c'è. Segnale: errori di env mancante in un worktree fresco, deterministici, su file che passano nel checkout principale. Mossa: `cp ../dazero/.env .` alla creazione del worktree, accanto al `npm ci`.

### **Una regola di `.gitignore` senza `/` iniziale mangia una cartella di codice, in silenzio**
Rotta nuova in `src/routes/api/v1/brands/[slug]/evidence/artifacts/`, 27 test verdi, `git add -A`,
commit — e nel commit la cartella non c'era. La riga era `artifacts/`: senza `/` iniziale git la
applica a **ogni** livello, non solo alla radice, e `git add -A` non protesta per un file ignorato.
In produzione sarebbe stato un 404 su un endpoint che in locale passava tutti i test. Segnale: il
conto in `git show --stat` non torna con i file che hai scritto, e `git status` non mostra niente.
Mossa: dopo il commit, `git show --stat HEAD` e conta; se manca qualcosa,
`git check-ignore -v <path>` dice quale riga l'ha presa. La riga si ancora (`/artifacts/`), non si
aggira con `git add -f`: il `-f` vale per te oggi, l'ancora vale per tutti domani.

### **Il `.env` copiato può puntare al progetto hosted: il 404 sembrerà un bug di permessi**
worktree con `.env` copiato ma `PUBLIC_SUPABASE_URL` sul progetto remoto: il login va, il brand locale esiste, ma `/app/<brand>` rende 404 "Brand not found" e la diagnosi scarta su RLS. In più una chiave segnaposto (`LLM_API_KEY` con dentro una frase italiana) passa i check di configurazione e muore 401 alla prima chiamata. Mossa: prima di sospettare RLS, `grep PUBLIC_SUPABASE_URL .env` (deve essere `http://localhost:8000`) e guarda gli `ai_calls`: le righe ok=false con 401 valgono più di ogni grep sul codice.

### Un test che sceglie un ramo in base all'env locale non è un test
`queue-dm.test` girava o no il ramo kit secondo `AGENT_KIT` del `.env` locale: sul laptop di chi lo ha spento passava, su chi lo ha acceso il turno andava nel kit e `harnessCalls` restava vuoto (`expected +0 to be 1`). Segnale: un test che fallisce solo su un'altra macchina, senza cambiamento di codice. Mossa: chi fissa `$env/dynamic/private` nel test (`vi.mock('$env/dynamic/private', () => ({ env: { AGENT_KIT: 'off' } }))`), come già fa `queue-kit-heartbeat.test` — la scelta del ramo è parte del test, non del computer che lo esegue.

### CI `Build` fails with `Invalid export 'X' in /api/...`, while vitest and svelte-check are green
Signal: a `+server.ts` exports a constant (shared with its test). SvelteKit only allows handlers, `config`, `prerender`… or `_`-prefixed names, and only `vite build` checks it. Move: put the constant in the `$lib` module the route already imports, and run `npx vite build` before pushing a new route.

### Un test di checkout rosso solo in locale: l'URL di ritorno è `https://www.dazero.co/...`
Signal: `successUrl`/`cancelUrl` attesi su `example.test` o `feega.test`, ricevuti sull'host di `PUBLIC_APP_URL` del `.env`; in CI verde. `appOrigin` legge `$env/dynamic/public`. Move: nel test `vi.mock('$env/dynamic/public', () => ({ env: {} }))`, come in `settings-actions-billing.test.ts`.

### `@dazero/*` si risolve dal `node_modules` del checkout principale
Un eval o un test lanciato da un worktree misura un ibrido: `$lib` punta alla copia del worktree, i pacchetti interni vengono dal checkout madre. Se hai toccato `packages/`, il worktree non lo vede. Per un confronto pulito: worktree di verifica con `node_modules` symlinkato a quello fresco.

### Il worktree DENTRO la repo dir: la pagina è viva ma non risponde (403 su `entry.js`)
Un worktree creato dentro la cartella della repo (`dazero/dazero-wt/<slug>`) risolve `@sveltejs/kit` dal `node_modules` del checkout padre: vite lo serve via `/@fs/...` **fuori dalla root del worktree** e risponde 403 — il bundle client non parte, la hydratazione non arriva, e ogni click "riuscito" dell'automazione browser non cambia nulla (SSR morto senza errori in console). Segnale: `performance.getEntriesByType('resource')` mostra `entry.js` con `responseStatus: 403`, i click vanno a un DOM senza handler. Mossa: il worktree sta **fuori** dalla repo (`../dazero-wt/<slug>`, come da docs/e2e-testing.md §1) con `npm ci` proprio.

### Verifica il `workdir` prima di ogni Edit
Con più worktree aperti (feature + verifica), un edit fatto nel checkout sbagliato tocca dev. È successo: `live.ts` modificato nel checkout principale per un secondo, poi `git checkout --` e riapplicato nel posto giusto. Il tool Edit non ti proteggere — proteggiti tu: guarda il percorso del file che stai per toccare, sempre.

### Il `git stash` è condiviso fra tutti i worktree — ora è BLOCCATO da un hook
`git stash` legge e scrive lo STESSO ref (`refs/stash`) per l'intero repository, non per worktree: stashare dentro un worktree e fare `git stash pop` in un altro applica lì le modifiche del primo. È successo: `git stash` nella feature ha creato uno stash (e spinto via i miei edit di `live.ts`), e il `pop` eseguito dopo un timeout del tool di shell ha riesumato le modifiche di un ALTRO worktree (`video.ts`, irrelate) dentro il mio — lasciando il mio `live.ts` senza i miei edit. Segnale: dopo un `git stash`/`pop` i file modificati non corrispondono a quelli che avevi in mano, o compaiono modifiche a file mai toccati nel branch corrente. Mossa: evita `git stash` in un worktree — per sospendere delle modifiche usa il checkout dedicato (o `git diff > patch && git checkout --` e poi `git apply`), e se devi proprio stashare verifica sempre `git stash list` + `git show stash@{0} --stat` PRIMA del `pop`; un `pop` che finisce in timeout non è affidabile, riapri il file a mano e ricontrolla che i tuoi edit ci siano ancora.
**Aggiornamento (30/8): non è più una raccomandazione.** Un agente ha stashato di nuovo dentro un worktree, e questa volta è andata bene solo per fortuna. Un hook `PreToolUse` su Bash (`~/.claude/settings.json`) ora rifiuta ogni comando che invochi `git stash`, in qualunque posizione della riga, e spiega le alternative nel messaggio di rifiuto. La regola sta anche in CLAUDE.md e AGENTS.md.

### Un test verde sul checkout principale può essere rosso nel worktree: il `.env` locale entra nei test
`$env/dynamic/private` in vitest porta dentro il `.env` DELLA MACCHINA. Il checkout principale può passare per cache Vite stantia (env congelata prima di una variabile), il worktree con cache fresca fallisce — v. `queue-dm.test`: con `AGENT_KIT=on` locale il turno scappava nel ramo kit e il mock di `./subagents` moriva su `createSubagentTools`. Segnale: stesso codice, esito opposto fra checkout e worktree, e nessuna differenza nel diff. Mossa: il test che prova un percorso specifico fissa le variabili che gli servono spente (`vi.mock('$env/dynamic/private')` con override), non conta sul `.env` di chi lo lancia.

### **Una patch cambiata in un PR non si propaga ai worktree impilati con `npx patch-package`**
patch-package non aggiorna uno stato già patchato: dopo un merge/rebase che tocca `patches/`, i worktree impilati falliscono sui test del parser (es. pi-stream) anche se su dev passano, e patch-package muore con "cannot apply". Mossa: dopo ogni merge che cambia `patches/`, `npm ci` + `npx patch-package` in OGNI worktree impilato — il reinstall del solo pacchetto basta se sei sicuro del lockfile.

### Una sessione precedente uccisa lascia una `vite build` orfana che scrive nella STESSA `build/`
Una sessione (agente o terminale) chiusa a metà `npm run build` non porta via il processo: il trap del genitore non lo tocca, e `vite build` resta parente di `init`, vivo per decine di minuti, a scrivere in `build/`. Rilanciare il build nello stesso worktree fa gareggiare due `vite build` sulla stessa cartella d'output — corruzione silenziosa, non un errore chiaro. Segnale: `ps -ef | grep "vite build"` mostra più di un processo con lo stesso `cwd`, uno con `PPID 1` e un'ora di avvio molto più vecchia. Mossa: prima di rilanciare un build lungo in un worktree, cerca ed elimina (`kill -9`) ogni `vite build`/`npm run build` orfano di QUEL worktree — non toccare processi di altri worktree che condividono la macchina.

### `gh pr merge --delete-branch` sulla base di una pila chiude la PR figlia
Mergiando #133 con `--delete-branch`, GitHub ha cancellato `feat/editor-layout` e ha CHIUSO #135
(base `feat/editor-layout`) invece di ri-puntarla su `main`: va riaperta come PR nuova. Segnale:
la PR figlia passa a `CLOSED` senza merge appena la base viene mergiata. Mossa: merge della base
SENZA `--delete-branch`, poi `gh pr edit <figlia> --base main`, e cancella il branch solo dopo.

### Una PR «Merged» su GitHub può non essere MAI arrivata su `dev`
La #52 («Run custom-agent turns on the Agent Kit») risulta `MERGED` su GitHub, con tanto di merge commit, e il task su Notion diceva «In production». In produzione non c'è mai stata: era aperta **contro `feat/kit-private-threads`**, non contro `dev`, e quel branch intermedio in `dev` non è mai entrato. Il merge commit è reale e irraggiungibile — un ramo staccato che nessuno ha più tirato. Il codice su `dev` continuava a portare il gate vecchio (`!personaId`) mentre tutti lo davano per migrato.
Segnale: una feature che «è stata mergiata» ma il cui codice sul branch vivo non c'è — e `gh pr view` che mostra `baseRefName` diverso da `dev`/`main`. Il sospetto va acceso da `gh pr list --state merged` con un base branch che non è quello di destinazione: una PR impilata è mergiata nella sua pila, non nel prodotto.
Mossa, due comandi, prima di credere a «merged»:
```bash
gh pr view <n> --json baseRefName,mergeCommit
git merge-base --is-ancestor <merge-commit> origin/dev && echo LANDED || echo NEVER LANDED
```
Se la pila si abbandona, le PR che ci stavano sopra non si chiudono da sole: vanno riportate a mano sul branch di destinazione (cherry-pick del merge commit, che essendo squash ha un solo genitore), e la risoluzione dei conflitti è il prezzo di averlo scoperto tardi.

### Un difetto e la sua correzione nello stesso ramo sono una trappola armata
La #372 aveva cinque commit, e il terzo annullava una regressione introdotta dal secondo: una
dichiarazione di contenuto AI spenta senza volerlo (`content_type` che perde il prefisso
`uploaded`, e `publish.ts` che da quel prefisso ricava se dichiarare). Il merge è stato fatto **al
secondo commit**. Risultato: su `dev` è finito il difetto senza la correzione, e chi lo aveva
scritto lo dava per consegnato perché sul SUO ramo era a posto.

Non è un errore di verifica del merge — quello è il sintomo, ed è coperto dalla lezione qui sopra.
La causa è la **forma della consegna**: una PR non è un'unità atomica, e chi la scrive non decide
dove viene tagliata. Cinque commit sono cinque stati possibili del ramo base, e se il commit N
introduce un difetto che il commit N+2 ripara, due di quei tagli lasciano il prodotto **peggio di
non aver mergiato niente**. La trappola resta armata finché qualcuno non preme merge nel punto
sbagliato, e nessuna review la vede: il diff completo della PR è corretto.

Segnale: nel ramo esiste un commit il cui messaggio dice «fix», «undo», «revert» o «restore» di
qualcosa che un commit precedente **dello stesso ramo** ha fatto.

Mossa: **nessun commit lascia il ramo in uno stato peggiore del precedente.** Se una tua correzione
annulla un tuo difetto introdotto prima nello stesso ramo, i due si fondono con `rebase -i` *prima*
della review, così non esiste taglio che possa separarli. È la regola di Kent Beck che questo repo
già ha — riordino separato dal cambio di comportamento — applicata al ramo invece che al singolo
commit. Il controllo, prima di chiedere la review:
```bash
git log --oneline <base>..HEAD                    # ogni prefisso è uno stato che può finire in produzione
git log --oneline <base>..HEAD -- <file-rischioso>   # quanti commit lo toccano: uno solo = sicuro per costruzione
```
**La domanda giusta è sulla STRUTTURA, non sul contenuto**: *quali commit toccano il file
rischioso*, non *quale stringa ci compare*. Il secondo comando risponde in una riga, senza loop e
senza pipe da cui possa uscire qualcosa di diverso a ogni giro. Se quel file è toccato da un commit solo, la trappola è
impossibile per costruzione — ogni prefisso lo contiene — e non serve leggere una riga. Se è
toccato da due e il secondo ripara il primo, è armata comunque, qualunque cosa dica il grep.

**E la stessa cura vale per come si SCRIVE il risultato.** «Solo il primo di quattro commit tocca
quel file» invecchia al quinto commit e obbliga a riverificare; «un solo commit tocca quel file»
resta vero finché nessuno lo tocca una seconda volta — che è esattamente la condizione di pericolo.
Un'affermazione che nomina un conteggio va rifatta a ogni push, una che nomina la proprietà si
difende da sola.

**E il controllo si sceglie perché non oscilla, non perché è breve.** Verificando proprio questa
cosa, `grep` su un `git cat-file` in un `for` ha dato a due persone tre risposte diverse alla stessa
domanda (`5, 2, 0, 0`, poi zero ovunque, poi righe di diff al posto del contenuto). `--name-only`
non oscilla: risponde con l'elenco dei file, che è un fatto del commit e non del modo in cui lo
interroghi. Un controllo che devi rifare per credergli non è un controllo — e qui la lezione sul
non fidarsi del proprio ramo stava per essere depositata sulla base di un loop mai testato.

Questa lezione è più forte delle altre due che l'hanno accompagnata, perché quelle dipendono da
qualcuno che si ricordi di controllare; questa toglie la possibilità che il taglio sia dannoso.

### Il dev server serve il branch di prima dopo un checkout nello stesso worktree
Segnale: una spec e2e fallisce come se la modifica non ci fosse (voce di menu assente, gesto che
non fa niente) e `curl http://localhost:<porta>/src/<file>` non contiene il codice appena scritto.
Vite non sempre vede i file cambiati in blocco da un cambio di branch. Mossa: dopo ogni cambio di
branch riavvia il dev server e controlla col `curl` del modulo prima di credere a un rosso e2e.

Anche senza checkout il watcher a volte smette di vedere i file salvati: il `curl` del modulo
mostra il codice vecchio. Stessa mossa, riavvio prima di ogni giro e2e.

### Un `ondblclick` di Svelte che non scatta mai
Segnale: il listener in cattura su `document` vede il dblclick sul tuo elemento, il gestore Svelte
no. Svelte 5 delega `dblclick`/`click` alla radice; un antenato (la tela, un nodo) ferma la
propagazione prima. Mossa: `addEventListener('dblclick', …)` diretto sull'elemento in un
`$effect`, e un test e2e che fa il gesto vero.

### Con un `.env` copiato nel worktree la suite unitaria diventa rossa
Segnale: dopo aver copiato `.env` per un e2e `@real`, `ai-models-sync`, `canvas-catalogue`,
`generate.test`, `settings-actions-upgrade` e altri falliscono con `.eq(...).eq is not a function`
o liste con un modello in più, e in CI sono verdi. Causa: i test leggono la configurazione vera
(chiavi Kie, Stripe) invece dei default vuoti. Mossa: sposta `.env` fuori dal worktree prima di
`vitest`, rimettilo solo per l'e2e.

### `npm ci` rifiuta un lock fuori sync, e macOS non ha `timeout`
Segnale: `npm ci` in un worktree nuovo cade con `Missing: @feega/host-client@0.0.0 from lock file`.
Mossa: `npm install --ignore-scripts`, poi `git checkout -- package-lock.json` così il lock non
finisce nel commit. Un `timeout 300 npx tsc ... | grep errore` su macOS non esegue tsc
(`command not found`, scartato dal grep) e il silenzio sembra un controllo pulito: lancia tsc senza
`timeout`, salva il log, e controlla che abbia righe prima di fidarti del filtro.

### Un'attesa breve su una promessa che si risolve da sola è un test che sfarfalla
Segnale: un test con `waitMs: 20` su una conferma che si risolve subito passa da solo e diventa
rosso quando la suite gira in parallelo (la gara con il timer la perde la promessa). Mossa: attesa
lunga (secondi) dove la promessa deve risolversi, attesa corta solo nel test della promessa che non
si risolve mai.

### Headless dpr 2 halves a scaled iframe, and a height report sent before its row resolved is lost
**Signal:** in a Playwright run with `deviceScaleFactor: 2` the page inside a frame lays out at half the frame's width and fills only its top left quarter, white elsewhere; at dpr 1 it is normal, and the desktop app on a real dpr 2 screen is too. **Move:** check the harness, not the editor: compare the iframe's `innerWidth` with the element's `offsetWidth` (720 against 1440 is the emulation) and run shots at dpr 1. Separately, the bridge sends a height only when it changes, so a report that reached `grew` before its row resolved stayed lost: `withReport` (`page-view.ts`) keeps it by route, and a frame asks for its height once after load (`feega:height-ask`). Guards: `a height report that arrives before its route is known`, `answers a height ask`.

### A page frame that grew once never shrinks, and a new bridge file is not served
**Signal:** Desktop and Phone frames far taller than the page, black below the footer; the editor's height reports repeat the frame's own height. **Cause:** `scrollHeight` is never below the iframe's `innerHeight`, so a tall frame measures itself. **Move:** in that case `heightMeter` walks the layout (`content-bottom.js`) for the real bottom; the parent never shows less than the device and ignores a report from another route (`path`). A new file imported by the bridge goes in `inspect/src/host/bridge-files.json` and needs `node inspect/build.mjs`, or the dev server answers 500 for the module and no height ever arrives. Guard: `page-height.test.ts`.

### Una pagina alta quanto il viewport non smette mai di crescere in un frame a tutta altezza
Segnale: in focus il frame Desktop si allunga a ogni report di altezza e mostra solo l'header;
in un browser normale la pagina è stabile. Una sezione `min-h-[100svh]` segue l'iframe, e
l'iframe segue lo `scrollHeight`. Mossa: misurare con `heightMeter` (`paint-signal.js`), che
scarta la crescita uguale a quella del viewport; per riprodurre, Playwright che ridimensiona il
viewport allo `scrollHeight` misurato, sul dev server del progetto (il build può differire).

### An editor on another site makes the app's own `document.cookie` third-party
**Signal:** a page in the preview writes a cookie from its own JavaScript and reads nothing back; the same page works in a normal tab. The idea that caused it: serve the editor from `localhost` and the app from `127.0.0.1` so Chromium gives each its own renderer process (it keys processes by site, not by port). **Cause:** the app frame becomes cross-site, so Chromium rejects the cookies it writes, with or without SameSite; cookies set by the server still work, which hides it. `--disable-features=SameSiteByDefaultCookies` did not help. **Move:** keep editor and app on the same site; `desktop/test/app-frame-cookies.mts` fails if `document.cookie` stops working in the app frame.

### `Origin-Agent-Cluster: ?1` separates the processes while `window.originAgentCluster` reads false
**Signal:** a heavy script in the app's frame stalls the editor's menus and typing: the editor and the app frames, both on `127.0.0.1`, share one renderer pid (Chromium keys processes by site, not port). **Move:** `desktop/src/main/agent-cluster.ts` adds the header to loopback responses; the processes then split (editor and app in different pids, a 300 ms block stalls the editor 4 to 22 ms instead of 316 to 1571) with cookies still first party. `window.originAgentCluster` stays false in both frames, so never use it to check; use `desktop/test/process-sharing.mts` (pids and lag) and run it at every Electron update, with `desktop/test/app-frame-cookies.mts` and `desktop/test/origin-rows.mts`. `FEEGA_ORIGINS_TOGETHER=1` turns the header off for a control run. With the header a page cannot set `document.domain`; that is expected and listed in the docs' known limits. In Chrome (`npx feega`) the editor server and the dev plugin send the same header (`editor-server.ts`, `vite.ts`); headless Chromium, 400 ms block in the app frame: editor worst frame 383 ms without, 17 ms with; `document.cookie` still works in the frame.

## Test: distinguere il tuo difetto dal rumore

### Un test "lento a intermittenza" può non essere lento affatto
Segnale: un test con budget di tempo fallisce in CI in 70–90 ms. Leggi l'errore, non il nome:
`cursor-smoothness` falliva per `Page.captureScreenshot: Unable to capture screenshot` (nessun
frame ancora nel compositor), non per jolt. Mossa: `gh run view <id> --log-failed` sulle run
rosse prima di toccare soglie. E un budget in ms assoluti su un runner GitHub oscilla 2× (shader
1080p: 27–62 ms, stesso codice): si misura in rapporto a un riferimento nella stessa pagina,
interlacciato, mediana.

### CI rossa con zero test falliti è una promessa non attesa, non un test tuo
`Test Files 649 passed | Tests 7259 passed | Errors 1 error`, e il job esce comunque 1. Non
cercare il test rosso: non esiste. Vitest conta come fallimento anche una `Unhandled Rejection`
sollevata FUORI da un test — qui `supabase.rpc is not a function` da `credits.ts`, arrivata da un
`loadDeferred` di `+layout.server.ts` che risolve dopo la fine del file che l'aveva avviata
(`home-redirect.test.ts`), su uno stub senza `.rpc`. Il file, eseguito da solo, passa: la promessa
fa in tempo a essere raccolta. Segnale: la riga `This error originated in "<file>"` seguita da
`It doesn't mean the error was thrown inside the file itself`.

**La mossa: cerca lo stesso messaggio su una run che NON contiene il tuo diff.** E qui sta la
trappola, pagata per intero: `gh run list --branch dev` restituisce anche la run del merge del tuo
stesso PR, che il tuo diff ce l'ha dentro. Preso quello per prova d'innocenza, hai scritto
«riprodotto senza le mie modifiche» avendo misurato esattamente le tue. La prova buona si prende
da un PR altrui e si verifica, non si assume:

```
gh run list --commit "$(gh pr view <altro-pr> --json headRefOid -q .headRefOid)" \
  --workflow ci.yml --limit 1 --json databaseId -q '.[0].databaseId'
gh run view <id> --log-failed | grep -c '<messaggio>'
git merge-base --is-ancestor <tuo-primo-commit> <quella-sha>   # deve dire NO
```

L'ultima riga è quella che chiude la questione: se il tuo commit non è antenato di quella sha, il
difetto è latente e non è tuo. E non fidarti del solo «dev è verde»: la run di dev può essere
caduta prima, sugli e2e, senza mai arrivare alla suite unitaria.

### La suite completa fallisce da sola: confronta run-per-run con dev puro
Sotto carico (worker paralleli) i test di timing e race cadono da soli: `redact` ≤ 200ms che ne impiega 404, JPEG ≤ 2MB, drain "executes exactly once". Lo stesso sottoinsieme, rilanciato isolato, passa. Prima di imputarsi un fallimento della suite completa: (1) rilancia il sottoinsieme isolato, (2) lancia la suite completa su **dev puro** nello stesso setup. Se dev fallisce uguale, il rumore non è tuo. Vero anche il rovescio: "tutta verde" sul tuo branch non dice niente se dev non lo è.

### Il numero di file rossi che cambia tra run è un timeout, non una race
"9 file rossi, poi 11, sullo stesso albero": quando l'insieme dei falliti varia tra run e la stragrande maggioranza dei test dice `Test timed out in 5000ms`, non cercare una race — è il timeout per-test al default di Vitest (5s) che i test I/O-bound attraversano in modo non deterministico secondo il carico della macchina (misurato: 38 timeout su 43 test falliti in una run, con picchi fino a 15 file su 509). Mossa: `testTimeout` esplicito in `vite.config.ts` (120s: i turni kit completi toccano i 40s da soli e oltre il minuto con la macchina satura da altre sessioni, e un hang vero brucia in minuti, non in secondi) e soglie perf ben sopra il rumore (`redact` da 200ms a 1s: il regex catastrofico che il guardrail caccia brucia in secondi, i 342ms di rumore no).

### Il sonno fisso prima dell'asserzione è la race in nuce
`await new Promise(r => setTimeout(r, 250))` e poi asserire su righe salvate in background: sotto il carico della suite intera i 250ms non bastano e l'asserzione vede lo stato a metà (`expected false to be true` su un `every(done)`). Segnale: test che passa da solo e cade solo nella suite completa, su un'asserzione che riguarda lavoro asincrono post-fine-turno. Mossa: `vi.waitFor(() => expect(statoFinale)...)` — aspettare la CONDIZIONE, non un numero di millisecondi sperato; già usato in `tool-job-drain.test`.

### Il `git rebase` scarta da solo il commit già squashato in dev
PR squash-mergiata + branch di lavoro con più commit: `git rebase origin/dev` riconosce il contenuto identico, salta il commit e resta solo quello nuovo. Zero conflitti. Poi `push --force-with-lease` e PR nuova con un commit solo.

### Guarda lo stato della PR prima di diagnosticare lag
`gh pr view` che mostra il vecchio head per minuti sembra cache di GitHub. Può essere che la PR sia **chiusa** e il branch cancellato — e che il tuo push l'abbia ricreato come orfano. `gh api repos/:org/:repo/pulls/N --jq '.state'` prima di ipotesi sulla freschezza dell'API.

### Il test che va in TIMEOUT (non che fallisce) è un modulo nuovo non mockato
Dopo un merge da dev, un test della PR entra in timeout di 30s invece di fallire: dev ha aggiunto un ramo (`AGENT_KIT=on` → `runKitTurn` dal drain) che il vecchio test non mocka, e la suite resta appesa a una sessione viva. Segnale: timeout senza AssertionError, e `.env` locale che accende la feature. Mossa: spegni il ramo non mockato nel `beforeEach` del suite (`env.AGENT_KIT = 'off'`) — il test copre il motore classico, non il bridge.

### Le factory `vi.mock` invecchiano col merge, non col typecheck
Il mock scritto nell'era della PR non dichiara gli export nuovi di dev (`createSubagentTools`, `MAX_CRITERION_CHARS`, `loadMemoryEntries`): l'errore `No "X" export is defined on the "Y" mock` esplode a runtime a metà test, mai in compilazione. Stesso segno per il fake supabase che manca di un metodo nuovo (`query.or is not a function`). Mossa: a ogni errore di quel tipo aggiungi l'export — o meglio `...actual` via `importOriginal` e override selettivi.

### Lo script fuori dalla suite marcisce in silenzio, e il `null as never` è la data di scadenza
`scripts/eval/creative.ts` moriva al primo passo con `TypeError: Cannot read properties of undefined`: `proposeRubrics`, `planStrategy` ed `executePlan` avevano perso il parametro `ai` in `80666f7e` («Drop the dead ai parameter from every signature»), e la sonda passava ancora `(null as never, BRAND, …)`. Nessun test la copre — è uno script, non un test — e nessuno la lanciava perché costa soldi veri, quindi il difetto è rimasto lì per settimane senza che niente diventasse rosso. Segnale: un `null as never` (o un `as any`) in testa a una chiamata, che è esattamente il cast che impedisce al compilatore di dire «quella firma è cambiata». Mossa: quando togli un parametro da una firma, cerca i chiamanti **fuori** da `src/` (`scripts/`, `cli/`) — e togli il cast, perché un argomento che ha bisogno di `as never` per passare il typecheck è un argomento che non dovrebbe essere lì.

### Su un'API che ignora i campi sconosciuti, una prova che «passa» non prova niente
Mandato a OpenRouter un `reference_images` con un URL invalido: accettato, quindi sembrava supportato-ma-rotto. Poi mandato un campo chiamato `pippo_inesistente`: accettato uguale. L'API **scarta in silenzio ciò che non conosce**, quindi il primo test misurava solo il mio errore di nome. Mossa: prima di concludere qualcosa da una richiesta accettata, manda un campo inventato di sana pianta — se passa anche quello, l'accettazione non dice nulla sul campo che ti interessa.

### 402 dalla sonda di drift e «Unauthorized» da `db:types`: è la quota di egress, non il codice
Con il progetto Supabase oltre la quota di egress, PostgREST risponde 402 a tutto (lo
schema-drift-check fallisce il proprio autotest) e la generazione dei tipi via MCP dice
`exceed_egress_quota`; `apply_migration` ed `execute_sql` via MCP invece funzionano. Segnale: 402
ovunque, anche su tabelle esistenti. Mossa: applica la migration via MCP, scrivi a mano le voci in
`database.types.ts` nel formato generato, dillo nel changelog e rigenera appena la quota torna.

### Egress alto con un database minuscolo: guarda gli URL firmati, non le query
Quota di egress superata con 5 utenti e un database da 100 KB. Gli edge logs per conteggio
mettono in cima `node_runs` e `assets` (migliaia di GET), ma sommando
`response.headers.content_length` per path il REST pesa < 1 MB: i byte stanno in
`/storage/v1/object/sign/...` e `render/image/sign`, con `cf_cache_status` HIT ≈ 0 e lo stesso
file scaricato decine di volte al giorno. Segnale: stesso path, token diverso a ogni richiesta.
Mossa: ordina per byte, non per richieste; un file privato deve avere UN URL finché la firma è
fresca (`signThumbnailUrls` lo ricorda), e un redirect a una firma non è `no-store`.

### Il test della PR può aspettare il vecchio contratto
`toHaveBeenCalledWith` con 6 argomenti contro un executor passato a 7 (dev ha aggiunto la riga `job`): fallisce nel merge senza che nessuno abbia toccato il file. Mossa: nel riesame di un merge, fai girare PRIMA i test dei file in conflitto — sono gli unici che fanno da spec su entrambi i lati.

## Una funzione che pretende un ordine va chiamata col nome dell'ordine che pretende

**Segnale.** La conversazione intera capovolta — la risposta sopra la domanda — e i messaggi più
vecchi al posto dei più recenti quando il thread supera il limite. Non «ogni tanto disordinata»:
sempre, e solo sulla lettura che passa dal log degli eventi.

**Causa.** `chronologicalTail(newestFirst, limit)` fa `slice(0, limit).reverse()`: è corretta solo
se l'input arriva `order('created_at', desc)`. Un secondo chiamante le ha passato la proiezione del
log, che esce in ordine di `seq` — cioè al contrario. Il tipo era `T[]` in entrambi i casi, quindi
il compilatore non aveva niente da dire, e il ramo di fallback restava giusto: la suite verde per
tutti e due.

**Mossa.** Il presupposto sta nel NOME, non in un commento: `chronologicalTail` per una lista
`desc`, `newestTail` per una già cronologica. E un ramo di lettura aggiunto senza test è il posto
dove questo ricapita: il test che ordina quattro messaggi costa tre righe.

## Un test che mocka il cancello di cui parla non dimostra niente

**Segnale.** Un test di route asserisce un comportamento di autorizzazione — «una chiave di sola
lettura passa», «un utente scaduto viene fermato» — e passa al primo colpo, senza essere mai stato
rosso per la ragione giusta. In cima al file c'è `vi.mock('$lib/server/cli-auth', …)`.

**Cosa succede.** Il verdetto che il test crede di misurare lo produce il mock, non il sistema.
È capitato con `check_content`: la route non chiama `checkApiKeyWriteAccess` perché sarebbe
ridondante, e il test concludeva che quindi una chiave di sola lettura arriva a calcolare. Falso:
`resolveCaller` nega **ogni** non-GET a una chiave `read` prima che la route parta. Il test
asseriva uno stato che la produzione non può produrre, quindi non poteva fallire mai — e intanto
diceva al prossimo lettore l'opposto della verità, che è peggio di non dire niente.

**La mossa.** Prima di asserire su un permesso, leggi dove il permesso viene deciso davvero, e
chiediti se il mock lo sta scavalcando. Se lo scavalca, resta una sola asserzione onesta: dato il
verdetto che l'upstream produce sul serio, la route lo rispetta e non lavora. Il resto — che
l'upstream produca quel verdetto — è un test dell'upstream, e va scritto lì o non va scritto.

## Un valore che il CHECK rifiuta è invisibile a una suite che mocka il database

**Segnale.** Una funzione che deposita qualcosa in una tabella «riesce» in ogni test e in
produzione la riga non c'è. Il codice scrive una stringa in una colonna con un `CHECK ... in (…)`,
e quella stringa non è nella lista. Nei log non c'è niente, perché il fallimento è gestito
best-effort: `{ error }` restituito al chiamante e mai stampato.

**Cosa succede.** Il vincolo vive nel database, il valore vive nel codice, e la suite mocka
Supabase: un insert finto accetta qualunque stringa, quindi il test è verde per costruzione. È
capitato a `brand_media.source`: `saveRenderedVideoToLibrary` scriveva `'ai'` e il `save_to_library`
della sandbox scriveva `'sandbox'`, nessuno dei due nel vincolo. Ogni video renderizzato veniva
pagato, caricato su storage e poi rifiutato dalla libreria con 23514 — l'esatto vicolo cieco che
quella funzione era stata scritta per chiudere. Il best-effort è la scelta giusta (non si fa fallire
un render pagato per un INSERT) ma trasforma il difetto in lavoro pagato e buttato in silenzio.

**La mossa.** L'insieme ammesso diventa **una costante esportata accanto al modello che governa la
colonna**, il campo è tipato su quella costante, e tre asserzioni la tengono onesta: la costante
confrontata con l'array dell'ultima migration che definisce il vincolo; una scansione del sorgente
che pretende ogni literal scritto in quella colonna dentro la costante; un `@ts-expect-error` sul
valore vecchio, che fa fallire `npm run check` il giorno in cui il tipo smette di mordere. Il test
che vale non è «il mock ha accettato l'insert» — quello non può fallire — ma «il valore è
nell'insieme che il database ammette», e va munito di un guardiano contro il passaggio a vuoto
(`written.length > N`): una scansione che non trova più niente deve fallire, non passare. E il
fallimento best-effort si fa sentire — `swallow()` dove `$lib` è già in casa, `console.error('[X] …')`
dove non lo è: resta non fatale, smette di essere muto.

**Il corollario che è costato due minuti in più.** `supabase-js` **risolve** con `{ error }` su un
23514, non rigetta. Un `.then(() => {}, () => {})` o un `.catch(() => {})` su una insert non vede il
vincolo nemmeno volendo: è gestione d'errore che non può funzionare. L'errore va letto dal valore
risolto.

## Un presidio creato a mano in produzione costa due volte, e la seconda non fa rumore

**Segnale.** Una migrazione che gira da settimane in produzione uccide `db:migrate` su un database
pulito, con un errore che nomina un oggetto che nessuno ha mai scritto in un file: qui
`42883 — function public.rls_auto_enable() does not exist`, da una `revoke` su una funzione che
esisteva solo in produzione perché era stata creata dalla dashboard.

**Cosa succede.** Il primo costo si vede: la catena si ferma, e siccome ogni file gira nella sua
transazione non si perde una riga, si perde tutto quello che viene dopo. Il secondo costo non si
vede ed è più caro: **un ambiente nuovo nasce senza il presidio**. `ensure_rls` accende la row level
security su ogni tabella nuova di `public`; senza, ogni tabella creata da lì in poi resta scoperta
finché qualcuno non legge `pg_class`. Un controllo di sicurezza che esiste in un ambiente solo non
è un controllo: è una coincidenza che regge finché non si ricrea il database.

**Perché la suite non lo vede.** Gira su Supabase mockato, dove nessuna migrazione viene applicata
davvero. A trovarlo è stato un agente che ricostruiva un database da zero per un altro lavoro — cioè
l'unica cosa che esercita l'ordine reale di applicazione. Vale la regola generale già pagata qui: chi
scrive la modifica la rilegge da autore, e la riga accanto la vede solo chi non ha una posta in gioco
su quella modifica.

**La mossa.** Quando `psql` o la dashboard creano qualcosa che deve esistere sempre — una funzione, un
event trigger, una policy, un bucket — quella cosa entra in una migrazione **nello stesso giorno**, in
forma idempotente: `create or replace` per una funzione, e per ciò che non ha un `if not exists`
(gli event trigger non ce l'hanno) una guardia sul catalogo. E la prova che serve non è che il file
gira in produzione, dove l'oggetto c'è già: è che gira su un database **vuoto**. Un database usa e
getta e due `psql` sono dieci minuti, e sono l'unico posto dove il difetto è visibile.

## Il vocabolario di una colonna si deriva dal CODICE, non dalle righe che ci sono

**Segnale.** Una correzione ovvia: un valore fuori dall'enum, sostituito con quello «giusto»
guardando la costante. Nessun test rosso, il vincolo passa, la PR sembra più pulita di prima.

**Cosa succede.** `posts.content_type` sembrava nomenclatura, e `post-from-asset.ts` ci scriveva
`image` e `carousel` — che sono FORMATI, non tipi. Sostituirli con `uploaded_image` era corretto
guardando `POST_CONTENT_TYPES` e sbagliato guardando `publish.ts:380`, che fa
`aiGeneratedMedia: !content_type.startsWith('uploaded')`: quel prefisso **è** la dichiarazione di
contenuto AI al momento della pubblicazione. Prima di quella modifica tutte e tre le forme
dichiaravano; dopo, immagini e caroselli presi dalla libreria smettevano di dichiarare. Un enum
allineato e una conformità spenta, nello stesso commit, senza un solo test rosso — perché nessun
test lega il prefisso di una stringa a ciò che viene dichiarato a un social.

**La mossa.** Prima di cambiare un valore in una colonna, `grep` di chi la **legge**, non solo di
chi la scrive — e in particolare di chi ne legge un *pezzo* (`startsWith`, `includes`, uno `split`),
perché quello non compare cercando il valore intero. Se un lettore ne ricava una decisione di
conformità, di pagamento o di pubblicazione, il valore non è nomenclatura: è un contratto, e la
riga accanto va letta prima di toccarlo. Il default in caso di dubbio lo dice già il commento
accanto a quella riga: sovra-dichiarare non è un rischio, sotto-dichiarare sì.

**E l'altra metà della stessa regola: nemmeno chi la SCRIVE.** Lo stesso giorno, nella stessa PR,
il vincolo `posts.source in ('plan','manual','radar','guest_preview')` è stato costruito contando
le righe di produzione — zero violazioni, elenco confermato. Ma due percorsi vivi scrivono
`cross_post` (il clone cross-post) e `founder` (la consegna video dall'admin): sono rari e non
avevano ancora prodotto righe. Il vincolo sarebbe morto con un 23514 alla prima esecuzione di uno
dei due, cioè avrebbe rotto quello che il codice scrive oggi.

**Un vocabolario convalidato contro i dati esistenti non è convalidato contro il codice.** Le righe
dicono soltanto se la migration passa adesso; non dicono se il vincolo è giusto. L'elenco si deriva
dai punti di SCRITTURA — e qui lo strumento c'è già: la sezione C di `scripts/schema-drift-check.mjs`
confronta ogni literal del codice con le liste `CHECK` dei file di migration e stampa file e riga.

**E conta QUANDO la lanci: prima di decidere, non prima di aprire la PR.** Non è una sfumatura.
Lanciata prima di scegliere il vocabolario, ti dice qual è la lista ammessa: è un input. Lanciata
quando la lista l'hai già scelta, ti dice solo se per caso avevi ragione — e a quel punto la leggi
da autore, cioè cercando conferma. Qui è stata lanciata dopo il merge, ed è esattamente per questo
che il difetto è passato: lo strumento aveva la risposta dal primo minuto, io sono arrivato con una
tesi da difendere. Il momento in cui guardi decide se stai leggendo o se ti stai dando ragione.

**Il corollario sul metodo.** A trovarlo non è stato un vincolo né la suite: è stato un altro
agente che leggeva la riga accanto per un lavoro diverso. E non e' «due persone attente»: ognuno
ha preso il difetto dell'ALTRO, mai il proprio. Chi scrive la modifica la rilegge da autore, e la
riga accanto la vede solo chi non ha una posta in gioco su quella modifica.

## Un `onConflict` sbagliato ha due facce: una non scrive, l'altra cancella

**Segnale.** Due segnali opposti, stessa causa. O una funzione riporta di aver salvato N righe e la
tabella non le ha — nessun log, nessuna eccezione, risultato positivo al chiamante. Oppure la
scrittura riesce e una riga che c'era prima non c'è più.

**Cosa succede.** `onConflict: 'brand_id,name'` esige un indice UNIQUE su quella coppia. Se non
c'è, Postgres risponde **42P10** (*no unique or exclusion constraint matching the ON CONFLICT
specification*) e `supabase-js` **risolve** con `{ error }` — non rigetta. Una chiamata che non
destruttura `error` non se ne accorge: su `competitors` esisteva solo `competitors_brand_idx`, che
è un indice normale, e il job «ri-cerca i concorrenti» riportava i concorrenti trovati scrivendo
zero righe. Non è un caso raro: `create index` e `create unique index` si leggono uguali di
sfuggita, e l'`onConflict` viene scritto guardando le colonne, non gli indici.

**L'altra faccia, che è la peggiore.** Se l'indice unico c'è ma è su una coppia DIVERSA da quella
che hai in testa, non c'è nessun errore: l'upsert riesce e **sovrascrive**. `brand_social_handles`
è unica su `(brand_id, platform)` — un handle per rete, non uno per nome — quindi scrivere un
secondo handle Instagram per lo stesso brand non ne aggiunge uno: cancella quello che c'era. È
stata una quasi-vittima in questa stessa PR, in due punti: la migration che spostava gli handle dal
campo sito (guardia scritta su `username`, cioè sulla colonna sbagliata: sarebbe morta con un 23505
abortendo TUTTA la migration) e il codice che li raccoglie in onboarding, che avrebbe silenziosamente
rimpiazzato un handle dichiarato dall'utente con uno dedotto da un campo compilato male. Il primo
caso fa rumore, il secondo no.

**La mossa per questa faccia.** Prima di un `onConflict`, leggi la coppia unica REALE e chiediti
cosa significa come regola di prodotto: `(brand_id, platform)` non è un dettaglio di indice, dice
«un brand ha un solo account per rete». Se la tua scrittura può produrre due righe che collidono su
quella coppia, stai scegliendo quale delle due sopravvive — quindi scegli esplicitamente
(`do nothing` per tenere l'esistente, `do update` per sostituirlo) invece di scoprirlo dopo.

**La mossa, per entrambe.** Ogni `onConflict` va verificato contro `pg_indexes` della tabella, non
contro l'intenzione: `select indexdef from pg_indexes where tablename = '<t>'` e cercare `UNIQUE`. È una
riga di SQL contro un difetto che non lascia tracce. E l'errore va **letto**: `const { error } =
await supabase.from(...).upsert(...)`, sempre — vale per il 42P10 come per il 23514.

## Un `catch` muto su un percorso di ricavi nasconde il difetto finché non lo cerchi a mano

**Segnale.** Nessun errore, nessun allarme, tutto verde — e un limite che non limita niente. Qui:
il gating crediti è stato spento in produzione per circa una settimana, l'AI girava senza quota
per chiunque, e non esisteva **una sola riga di log** che lo dicesse. È emerso solo perché
qualcuno è andato a leggere `billingProvider()` per un altro motivo.

**Cosa succede.** Un fallback permissivo scritto per un caso legittimo (il fork self-hosted senza
billing) copre anche il caso illegittimo (il provider a pagamento che non si carica in
produzione), e i due sono indistinguibili da fuori: entrambi restituiscono lo stesso provider che
concede tutto. Il `catch` senza log li appiattisce.

**La mossa.** Su un percorso che decide se si può spendere o incassare, il fallback si riporta —
`swallow()` (console + Sentry), una volta per processo se il chiamante è un hot path. E si
distingue sempre **la scelta** dall'**incidente**: `BILLING_PROVIDER=open` impostato di proposito
resta silenzioso, il fallback non voluto no. Un allarme che suona anche quando va tutto bene viene
ignorato, e allora tanto valeva il silenzio.

**Il test che lo tiene.** `src/lib/server/billing/fallback-report.test.ts`: il fallback riporta,
la scelta esplicita no, e riporta una volta sola.

## Una guardia che legge il nome dell'host, e segue i redirect, non è una guardia

**Segnale.** Una funzione scarica un URL e la difesa è una lista di pattern di hostname
(`isUrlSafe`, `!u.includes('localhost')`, una regex su `.local`), oppure il tetto di byte sta
DOPO un `await res.arrayBuffer()`, oppure `fetch` è chiamata senza `redirect: 'manual'`. Tre
sintomi diversi dello stesso difetto: ciò che viene controllato non è ciò che viene raggiunto.

**Perché non regge.** Il nome è scelto da chi attacca e il DNS pure: `cdn-innocuo.example` può
risolvere su `127.0.0.1` o su `169.254.169.254` e la stringa resta impeccabile. Il redirect è
peggio, perché la destinazione non l'hai nemmeno vista: un URL pubblico risponde `302 Location:`
e la guardia aveva già approvato l'unico URL che ha guardato. E un tetto applicato dopo aver
bufferizzato è un tetto che si applica a memoria già consumata — 100MB entrati per rifiutarne 5.

**Mossa.** Tre proprietà, e servono tutte e tre insieme:

- **risolvi, poi controlla** l'indirizzo che torna dal resolver, non l'hostname;
- **ricontrolla ogni hop** (`redirect: 'manual'` + ciclo tuo), schema compreso: un `302` da https
  a http consegna il file a chiunque stia sul percorso;
- **applica il tetto mentre il corpo arriva**, e per un file **rifiuta** invece di troncare — un
  JPEG tagliato è un asset corrotto salvato come se fosse intero.

In questo repo tutto ciò esiste già in `safeFetchBytes` (`tool-guard.ts`): **riusala, non
riscriverla.** Due copie di una guardia SSRF sono due guardie che divergono, e la seconda diverge
in silenzio. Se un chiamante ha bisogno di regole diverse (solo https, un tetto più alto, un altro
User-Agent) quelle sono *parametri* della guardia — mai un `if` prima della chiamata, che il ciclo
dei redirect non vedrebbe.

**Dove guardare per prima.** Le funzioni il cui URL lo sceglie un MODELLO: lì l'input è già
collegato a contenuto ostile, e il difetto smette di essere teorico.

**E il test che lo prova non è quello dell'esito.** Bufferizzare-e-poi-misurare restituisce lo
stesso rifiuto di fermarsi a metà: il test passa e non prova niente. Conta i pezzi che il lettore
TIRA — prima ne chiedeva 400 su un tetto di venti.

## Un fake che risponde alla domanda sbagliata nasconde il difetto che cercavi

**Segnale.** Uno stub di `fetch` fatto a mano: `headers: { get: () => 'image/png' }`, più un
`arrayBuffer()` e nessun corpo. Risponde `'image/png'` a `location` e a `content-length`, cioè
racconta una risposta che nessun server manderebbe mai — e il giorno che il codice sotto comincia
a leggere quegli header, o a leggere il corpo a stream, il test si rompe per il motivo sbagliato.

**Mossa.** Negli stub di rete usa una `Response` vera: `new Response(bytes, { status, headers })`.
Costa una riga in meno e non può mentire su un header che non hai previsto.

**Corollario sulle fixture.** Un URL di prova come `https://cdn.example` smette di funzionare nel
momento in cui la guardia RISOLVE l'host invece di leggerlo: il rifiuto arriva da `ENOTFOUND` e
non dalla proprietà sotto esame. Usa un indirizzo scritto per esteso (`https://93.184.216.34`):
`dns.lookup` lo restituisce senza interrogare nessuno, e resta pubblico.

## Un timeout nella suite completa non è un difetto finché non lo riproduci da solo

**Segnale.** `npm run test:unit` riporta `Hook timed out in 60000ms` o `Test timed out in
30000ms` su file che non hai toccato, e la stessa suite era verde un'ora prima.

**Cosa succede.** Il costo è il *transform* di Vite, non il test: con la cache fredda — o con
altri lavori pesanti sulla stessa macchina — il grafo di `$lib/agent/tools/index` supera da solo
il budget del `beforeAll`. Nella stessa sessione lo stesso file è passato in 53s e fallito a 60s
solo perché in parallelo girava un'altra suite.

**La mossa.** Prima di diagnosticare, isola: esegui il file DA SOLO, a macchina scarica. Se serve
la prova che il difetto non è tuo, salva le modifiche in una patch
(`git diff > /tmp/x.patch`, mai `git stash`), ripristina i sorgenti, riesegui: se fallisce anche
senza le tue modifiche, è ambiente. Il timeout del `beforeAll` scritto nel file vince sul flag
`--hookTimeout` della CLI, quindi per una diagnosi va alzato nel file e rimesso subito dopo.

## Un IPv6 può portarsi dentro un IPv4, e il divieto va all'indirizzo dentro

**Segnale.** Un classificatore di indirizzi privati che tratta l'IPv6 per come *comincia* —
`::1`, `^f[cd]`, `^fe[89ab]` — e l'IPv4 con le sue regole, senza che i due si parlino. Provalo
con `::ffff:127.0.0.1`: se risponde "pubblico", il buco c'è.

**Cosa succede.** `::ffff:127.0.0.1` (mapped), `2002:7f00:1::` (6to4) e `64:ff9b::7f00:1` (NAT64)
sono tutti modi di scrivere `127.0.0.1` dentro un IPv6, e l'indirizzo che viene chiamato davvero è
quello dentro. `dns.lookup(host, { all: true })` restituisce i record **AAAA verbatim**, quindi la
forma arriva alla guardia esattamente così: basta un AAAA su un nome pubblico. La forma con le
parentesi è rifiutata solo perché `URL.hostname` le tiene e la risoluzione fallisce — un rifiuto
per **effetto collaterale**, che sparisce il giorno che qualcuno normalizza l'hostname.

**Mossa.** Estrai l'IPv4 incapsulato e rimandalo alle regole IPv4, invece di allungare la lista
dei prefissi vietati: una lista si allunga a ogni forma nuova, e la forma nuova la scopri dopo che
ti è passata davanti. Espandi il `::` e leggi gli hextet per posizione — `::ffff:7f00:1` e
`0:0:0:0:0:ffff:7f00:1` sono lo stesso indirizzo e una regex sul prefisso ne vede uno solo.
Un IPv4 pubblico incapsulato deve restare pubblico: la regola è quella dell'IPv4, non un divieto
sul prefisso.

**E il test giusto non è quello del classificatore.** Quello prova la funzione; la proprietà che
conta è che `assertPublicUrl` rifiuti un host il cui **AAAA** è una di quelle forme — con
`lookup` sostituito perché restituisca `family: 6`. È il test che resta vero anche se domani il
rifiuto smettesse di arrivare dal ramo che lo produce oggi.

**Corollario generale.** Quando un rifiuto arriva "per fortuna" da un ramo diverso da quello che
dovrebbe produrlo (qui: «could not resolve» invece di «non è pubblico»), non è protezione: è una
coincidenza con la data di scadenza. Fissala in un test che nomina la proprietà, non il
meccanismo.
## Il file che leggi non è sempre il file che è in produzione

`https://mcp.dazero.co/.well-known/oauth-protected-resource` annunciava
`authorization_servers: ["https://dazero.co"]` mentre `authServerUrl()` in `cli/lib/config.ts`
— letto in questo repo, su `dev` e su `main` — restituisce `https://www.dazero.co`. Nessuna
delle due letture era sbagliata: il progetto Vercel che serve quel dominio (`dazero-cli`) è
agganciato al repo **pre-monorepo** `andreabuttarelli/dazero-cli`, il cui `authServerUrl()`
ritorna ancora l'apex, e la cui ultima deploy di produzione è di tre settimane prima
dell'import nel monorepo. Il codice giusto non è mai arrivato in produzione perché nessuno
deploya quel dominio da qui.

Segnale: la produzione contraddice il codice che hai appena letto, e il `git log` del file
mostra un solo commit — quello di import — senza traccia della modifica che stai cercando.
Mossa: prima di diagnosticare, chiedi a Vercel **da quale repo e da quale commit** è servito
quel dominio (`list_projects` → `link.repo`, `list_deployments` → `meta.githubCommitRepo`).
Una funzione letta in locale non è una prova su cosa gira: il repo di origine è parte della
domanda.

**La regola dietro**: quando un dominio del prodotto non è servito dal repo in cui stai
lavorando, il repo non può ripararlo — può solo smettere di regredire. Il test di contratto
serve comunque, perché il giorno in cui il dominio torna a essere servito da qui il difetto
non rientra; ma la riparazione è ripuntare il progetto, e va detta come tale invece di essere
spacciata per un fix di codice.
## Una colonna che la migration non ha mai creato si traveste da «brand non trovato»

**Segnale.** Una lettura che «non può fallire» torna `null` per tutti — non per un tenant, non a
intermittenza: per tutti — e la superficie sopra risponde con un errore di chi chiama (404, «Brand
not found»). La suite è verde, perché il client Supabase è mockato e un mock non ha uno schema.

**Cosa succede.** `orgBillingForBrand` seleziona `plan, stripe_customer_id, stripe_subscription_id`
da `organizations`. In produzione quelle colonne non ci sono: la migration `20260903190000_org_billing_schema.sql`
non è mai stata applicata, perché i deploy di questo repo non applicano migration. PostgREST
risponde 400, `supabase-js` **risolve** con `{ data: null, error }`, la funzione ignora `error` e
restituisce `null`, e il chiamante legge quel `null` come «questo brand non ha un'org». Il bottone
del portale su `/app/billing` risponde 404 a chiunque, e sembra un problema di permessi.

**La mossa.** Prima di diagnosticare il codice, `node scripts/schema-drift-check.mjs`: è in sola
lettura, punta alla produzione senza paura, ed esce 1 con l'elenco delle colonne che il codice
nomina e il database non ha. Va eseguito **dopo ogni migration scritta e prima di ogni PR che
tocca il database** — non solo quando qualcosa è già rotto. Un `select` di colonne che potrebbero
non esistere non è mai «non può fallire»: o si legge `error`, o il difetto arriva travestito da
colpa di chi chiama.

## Una patch «scaduta» può esserlo solo sulla tua macchina

**Segnale.** `patch-package` dice `Patch was made for version: X / Installed version: Y`, con Y più
nuova. Sembra ovvio: la dipendenza è andata avanti, la patch è da buttare.

**Cosa succede.** In questo repo ci sono due lockfile: `package-lock.json`, tracciato, che la CI usa
con `npm ci`, e `bun.lock`, non tracciato, che vive sulla macchina di chi ha lanciato `bun install`.
Divergono. Il primo pinnava `@ai-sdk/harness@1.0.87` — esattamente la versione della patch — mentre
bun aveva risolto la 1.0.101. La patch era **viva per tutti tranne che lì**, e cancellarla ha fatto
diventare rossa la CI e ha tolto due comportamenti veri: le scritture in blocco di `writeSkills`
(6,9 secondi di attesa) e la conservazione delle parti immagine nell'adattatore pi, che senza patch
**degrada in silenzio** invece di fallire.

**Mossa.** Prima di dichiarare scaduta una patch, leggi la versione nel lockfile **tracciato**, non
quella in `node_modules`. Se coincide con quella della patch, la patch è viva e il problema è
l'install che hai davanti.

**Corollario, e qui è il punto.** Tre errori nello stesso blocco sembravano tre conferme
indipendenti: due dicevano «la patch non applica», il terzo «il pacchetto non c'è». Erano tre
sintomi di **una causa sola** — l'albero di `node_modules` rotto — e nessuno dei tre parlava delle
patch. Dopo un `npm install` pulito applicano tutte e tre. Più errori insieme invitano a
concludere; guarda invece se hanno un antenato comune.

## Un ciclo di import tenuto in piedi dall'ordine cade quando togli un import morto

Cancellato `genWithRetry` — zero chiamanti — e con lui l'`import` che stava alla **riga 2** di
`content-preview/images.ts`. Il server ha smesso di partire: `500` su ogni rotta, e nei log
`[vite] The dependency module is not yet fully initialized due to circular dependency`.

Il ciclo non l'avevo creato io. Era già lì, e si chiudeva così:

```
referrals → credits → scheduler → director → content-preview → caption-quality
    ↑                                                                │
    └───────────────── blog-site ◄─── images ◄───────────────────────┘
```

`images.ts` importava `blog-site.ts` per **una funzione pura di cinque righe** (`firstLogoUrl`,
che legge il primo logo da un array), e `blog-site.ts` è il blog pubblico intero: Marked, client
admin, referral. Finché la riga 2 tirava dentro `plan-pipeline` per primo, i moduli si
inizializzavano in un ordine in cui il cerchio si chiudeva dopo che i pezzi che servivano erano
già pronti. Togliere quell'import ha cambiato l'ordine, e basta.

**Segnale**: una cancellazione di codice morto — un import inutilizzato, una funzione senza
chiamanti — fa comparire `circular dependency` su moduli che non hai toccato. Il file nell'errore
(qui `referrals.ts`) non è il colpevole: è solo dove il cerchio si è chiuso per primo.

**Mossa**: non rimettere l'import morto, e non spostare la cancellazione. Trova il ciclo leggendo
in ordine i `Error when evaluating SSR module` nel log — sono la catena, dall'ultimo al primo — e
**taglialo dove il pezzo condiviso non ha dipendenze**: `firstLogoUrl` è finita in
`$lib/brand-fields.ts`, che è un foglio (zero import) fatto apposta per le funzioni pure sui campi
del brand. Un modulo pesante importato per un helper puro è sempre l'anello da tagliare.

**E la lezione più larga**: un ciclo che regge solo grazie all'ordine di inizializzazione è già
rotto, semplicemente non te l'ha ancora detto. Vale la pena scoprirlo togliendo un import morto in
un pomeriggio, invece che aggiungendo una riga a un file qualunque un venerdì.

**Il controllo che l'ha preso, e quello che non l'avrebbe preso**: `npm run dev` sulla rotta vera.
I 7.289 test unitari erano verdi, `svelte-check` non aveva niente da dire, e il build non era
ancora stato provato. Un ciclo di inizializzazione si vede solo eseguendo — è precisamente il
motivo per cui il cancello del browser non è sostituibile con una suite verde.

## Un mock incompleto non fa fallire un test: fa cadere la suite, e a intermittenza

CI rossa con **7.309 test verdi su 7.309**. Il job falliva su un `Unhandled Rejection`:
`TypeError: supabase.rpc is not a function`, con dentro `home-redirect.test.ts` un file che il
commit non aveva toccato. In locale non si riproduceva.

La catena: `+layout.server.ts` lancia `loadDeferred`, una promessa che **nessuno attende** (SvelteKit
la trasmette in streaming). Il mock supabase del test rispondeva a `from()` con un Proxy che
accetta qualunque metodo — l'autore il rischio l'aveva previsto, e l'aveva scritto nel commento
sopra — ma non rispondeva a `rpc()`. Dentro il differito ci si arriva:
`remaining()` → `getCreditsUsage()` → `fetchStripePeriodStart()` → `supabase.rpc(...)`.

Quindi il rifiuto c'era sempre. Quello che cambiava era **se atterrava prima che il run finisse**,
e quello dipende da quanti file di test esistono e in che ordine vitest li distribuisce. Il commit
ne aveva rimosso uno e aggiunto un altro: abbastanza per spostare la schedulazione e far uscire
allo scoperto un guasto che era lì da prima.

**Segnale**: `Test Files N passed`, `Tests M passed`, e il job rosso lo stesso, con `Errors 1` e un
`Unhandled Rejection` che nomina un file che non hai toccato. Un `grep` su `FAIL|Tests ` nell'output
locale **non lo vede**: la riga da cercare è `Errors` / `Unhandled`.

**Mossa**: completare il mock alla fonte (`rpc: () => chain`, come `from`), non inseguire l'ordine
dei test e non ritentare il job sperando che vada. Un mock che copre solo i metodi che il percorso
felice usa è una bomba a orologeria: il primo cambiamento di schedulazione la innesca, e il file
che esplode non è quello che l'ha piazzata.

**La regola dietro**: dove il codice lancia una promessa che nessuno attende, un mock parziale non
degrada — abbatte tutto il processo. O il mock risponde a qualunque cosa (Proxy), o quel percorso
va atteso e asserito.

## `set role` non è `auth.role()`: una security-definer interrogata da psql risponde zero

Verificando che `sum_org_ai_cost_usd` contasse finalmente una riga senza brand, la funzione ha
risposto **0** mentre la stessa somma scritta a mano sulla tabella rispondeva `0.033646`. Sembrava
esattamente il difetto che stavo chiudendo — la migration non applicata, o il `left join` che non
teneva.

Non era né l'una né l'altro. La funzione porta una guardia:

```sql
and ( auth.role() = 'service_role' or p_org_id in (select public.auth_org_ids()) )
```

`auth.role()` legge il **claim del JWT** (`request.jwt.claims`), non il ruolo Postgres. Da psql
quel claim non c'è, quindi la guardia è falsa per ogni riga, il `where` non ne seleziona nessuna e
`coalesce(sum(...), 0)` restituisce uno zero perfettamente legittimo. `set role service_role` non
cambia niente: è l'altro concetto di ruolo.

**Segnale**: una funzione `security definer` sotto RLS risponde `0` o zero righe da psql, mentre la
query equivalente scritta a mano risponde. Nessun errore, nessun permesso negato — solo un vuoto
che si legge come un difetto della funzione.

**Mossa**: mettere il claim prima di chiamarla, nella stessa sessione.

```sql
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.sum_org_ai_cost_usd(...);
```

**La regola dietro**: una funzione che decide chi può vedere cosa va interrogata con l'identità che
avrà in produzione. Interrogarla senza è come chiamarla da un utente anonimo e concludere che la
tabella è vuota — e la conclusione sbagliata qui è la peggiore possibile, perché «somma zero» è
proprio la forma del difetto che si sta cercando.

## Un test rosso può importare `bun`, non `bun:test` — e vitest non ha un alias per quello

In un worktree pulito la suite chiude con `Test Files 2 failed | 664 passed` e **`Tests 7387
passed`, zero test falliti**: i due file non falliscono, non si caricano proprio. Uno è
`hooks.server.test.ts` (manca `.env`, già qui sopra). L'altro è `cli/mcp/vercel-config.test.ts`:

```
Failed to load url bun (resolved id: bun) in cli/mcp/vercel-config.test.ts
```

`vite.config.ts` aliasa `bun:test` → `vitest`, che è ciò che fa girare i test della CLI sotto
vitest. Ma quel file importa anche `import { $ } from 'bun'` — il **runtime**, non il framework di
test — e per quello non c'è alias possibile: è l'eseguibile bun.

**Segnale**: `Test Files N failed` con `Tests M passed` e **zero** `×`. I file non hanno test
rossi, hanno un import che non risolve. Cerca `Failed to load url`, non `FAIL`.

**Mossa**: prima di attribuirsi il rosso, `git log -1 <file>` — se non l'hai toccato tu,
riproducilo sul checkout principale. E poi **aggiustalo**, perché blocca la CI di tutti: in questo
caso `$` serviva a una riga sola (`git ls-files`), e `execFileSync` da `node:child_process` la fa
girare sotto entrambi i runner.

**La regola dietro**: un file di test che vive sotto due runner può usare solo ciò che entrambi
hanno. `bun:test` ha un alias; il **runtime** `bun` no, e non può averlo — è un eseguibile.
## Un client service role più un identificatore che arriva da fuori

**Segnale.** Da qualche parte c'è `createAdminClient()` — o, sul percorso a chiave API, il
`supabase` che `authenticate()` restituisce, che è la stessa cosa con un altro nome — e nella
stessa funzione c'è un id preso da `params`, dal corpo della richiesta, o da un `formData`. Il
codice attorno ha l'aria protetta: un `.eq('brand_id', …)` da qualche parte, un `canEnter`, un
404 sul brand. Sembra a posto, e in quattro casi su quattro non lo era.

**Cosa succede.** `service_role` ha `bypassrls=true`: le policy non vengono nemmeno valutate.
Quindi la protezione è solo quella scritta a mano, e si rompe in tre modi che sembrano diversi e
sono lo stesso:

1. **Il `WHERE` è scopato, il bersaglio no.** L'update sull'articolo porta `brand_id`, la delete
   sui tag che segue no. La riga vicina protetta fa sembrare protetta anche quella dopo.
2. **Il `WHERE` è scopato, il `SET` no.** Il corpo grezzo finisce nell'update: la riga si trova
   nel tuo brand e si riscrive col `brand_id` di un altro.
3. **Non c'è nessun `WHERE` da scopare: il tenant È il valore che arriva da fuori.**
   `insert({ brand_id: body.brandId })`. Qui non attraversa il dato, attraversa il **conto** —
   `credits.ts` somma quelle righe di `ai_calls`, quindi il consumo di uno lo paga un altro.

E il fallimento è muto in tutti e tre: **zero righe toccate non è un errore per PostgREST**,
quindi un update scopato che non trova niente lascia `error` nullo e il codice prosegue fino alla
scrittura non scopata che gli sta dietro. Un endpoint che risponde `200 {"ok":true}` su una riga
che non ha toccato è la stessa disonestà, un gradino più in basso.

Perché nessuno se n'era accorto: il cancello che sembrava un confine non lo era. `canEnter` si
descrive da sé come *«una porta commerciale, non un confine di sicurezza»* — chi leggeva la route
vedeva un `403` in cima e smetteva di cercare.

**La mossa.** `src/no-cross-tenant-writes.test.ts`, tre regole sul sorgente, una per forma. Non
sono state scritte per essere verdi: ognuna è stata provata sul sorgente **prima** della
correzione e ha trovato il proprio difetto lì — 1, 1 e 6 occorrenze. Una guardia che non è mai
stata rossa non dimostra niente, e ne abbiamo trovate cinque così in una sola giornata.

Niente allowlist: la prima regola incontra sette scritture di quella forma e sei sono sane, ma
un'allowlist da sei voci diventa un timbro alla settima. Le sei si sdoganano sul merito — una
lettura scopata che torna indietro, o `updateBrandRow`/`deleteBrandRow`, che contano le righe che
hanno toccato. Un update scopato che nessuno conta **non** vale come prova: quella riga sola è la
differenza fra la regola e un placebo.

Per il caso 3 la verifica sta in `ownsBrand` (`access.ts`): gira la domanda al database col client
dell'utente, dove le policy di `brands` rispondono con la stessa regola che `loadBrandForUser`
riapplica a mano. Un client non marchiato `markRlsScoped` riceve `false` — il default è il
rifiuto, così un percorso nuovo che si dimentica di marchiarsi resta chiuso invece di aprirsi.

Quattro occorrenze trovate solo perché qualcuno è andato a cercarle: la quinta arriverà, e allora
il costo di questa lezione è già stato pagato.
## Una policy permissiva può solo aggiungere accesso, e quella nata dalla dashboard non è in nessun file

Un red team ha scritto un file nella cartella di un altro utente sul bucket `media`, con un account
autoregistrato. In `supabase/migrations` non c'era niente di sbagliato: `media insert own folder`
(0004) chiedeva `(storage.foldername(name))[1] = auth.uid()::text` dal primo giorno. Accanto, creata
a mano dalla dashboard e in nessun file del repo, c'era `Allow authenticated uploads to media
bucket` — `with check (bucket_id = 'media')`, nessuna condizione sulla cartella.

**Segnale**: la policy stretta esiste, la leggi, sembra giusta, e l'attacco passa lo stesso. Oppure:
`npm run db:migrate` su un database pulito produce uno schema che si comporta **diversamente** dalla
produzione, e nessuno dei due è rotto.

**Mossa**: quando una policy «non difende», non rileggerla — **elencale tutte**, sullo stesso
oggetto:

```sql
select policyname, roles::text, cmd, qual, with_check
from pg_policies where schemaname = 'storage' and tablename = 'objects';
```

e confronta l'elenco con quello che le migration creano. Vale anche per i bucket
(`storage.buckets`): `email-assets` esiste in produzione e in nessuna migration.
`scripts/schema-drift-check.mjs` guarda tabelle e colonne, **non** policy e bucket.

**La regola dietro**: le policy permissive si sommano in **OR**. Una policy permissiva non può
restringere niente — la più larga vince sempre, e ogni policy stretta che le sta accanto è
decorativa. Quindi «aggiungo una policy più stretta» non è mai una fix: la fix è togliere la larga.
E un test che verifica una policy deve prima **ricreare la deriva** che la produzione ha davvero,
altrimenti misura un database che non è mai esistito e passa mentre il buco resta aperto.

## Una policy RLS vincola la riga, non la colonna

`profiles` aveva due policy e basta, e la seconda diceva `for update using (id = auth.uid()) with
check (id = auth.uid())`. Letta di corsa sembra completa: «puoi scrivere solo la tua riga». È vera,
ed è insufficiente — perché la riga contiene `approved_at`, che è il cancello della beta chiusa, e
`with check` non ha niente da dire su QUALE colonna stai scrivendo. `PATCH
/rest/v1/profiles?id=eq.<sé> {"approved_at":"..."}` risponde 200. La stessa forma su
`organizations` (`org owner all`, `ALL`, `owner_id = auth.uid()`) vale soldi: `plan = 'pro'` porta
la quota da 400 a 11.250 crediti senza passare da Stripe, perché `resolveOrgBilling` legge
`organizations.plan` per primo e non lo confronta con niente.

**Segnale**: una tabella con una policy `ALL` o `UPDATE` senza restrizione di colonna, e fra le
colonne almeno una che **decide un diritto** invece di descrivere un dato — `approved_at`, `plan`,
`status`, `activated_at`, `stripe_subscription_id`. Il confine che manca non è fra tenant: quello
regge. È fra ciò che un utente **possiede** e ciò che un utente **può decidere di sé**, e non
somiglia a un'intrusione perché è il proprietario che modifica il proprio oggetto — motivo per cui
un red team che attacca il confine fra clienti non lo trova.

**Mossa**: il livello che sa distinguere le colonne è il GRANT, non la policy. `revoke update on
<t> from authenticated` e poi `grant update (<colonne>) on <t> to authenticated`, con lo stesso
gesto su `insert` — una policy `ALL` lascia anche NASCERE una riga già `pro`. E l'elenco sta in UN
posto per tutte le tabelle, non uno per tabella: tre registri in tre file divergono al primo
cambiamento, e divergono in silenzio.

**La regola dietro**: quando si aggiunge una colonna, la domanda «chi la decide?» va posta prima,
non dopo. Il grant per colonna la pone da solo — una colonna nuova nasce non scrivibile, e il
percorso che ne ha bisogno si rompe subito e a voce alta. Il contrario (nasce scrivibile, e si
scopre quando qualcuno la usa) è il difetto che si è pagato qui due volte.

## Un `revoke` in una migration non è uno stato: è un evento

Le quattro `SECURITY DEFINER` senza controllo nel corpo — `brand_provider_spend_usd`, le tre
`agent_kit_*` — hanno tutte la loro `revoke ... from public, anon, authenticated` scritta nella
migration che le ha create. In produzione ha attecchito: otto combinazioni su otto false, verificate
con `has_function_privilege`. Sullo stack self-hosted locale, stesse migration, **otto su otto
vere**: `proacl` mostra `=X/...`, cioè PUBLIC con `execute`, su tutte e quattro.

**Segnale**: due database che dicono di avere le stesse migration applicate e rispondono in modo
diverso a `has_function_privilege('anon', '<fn>(...)', 'execute')`. Il record in
`app_schema_migrations` dice che il file è passato, non che il suo effetto è ancora lì: un
ripristino, una dashboard, uno strumento che ricrea la funzione e le rimette i grant di default
lasciano il record intatto e l'ACL no — e `db:migrate` non ripasserà mai su quel file.

**Mossa**: il grant si rimette, ma non è la difesa. La difesa è il filtro DENTRO il corpo, che
regge anche se il grant torna — la forma è in `20260905120000_secdef_least_privilege.sql`. E lo
stato vero si guarda in `pg_proc.proacl`, non nell'elenco delle migration applicate;
`npm run test:privileges` fa esattamente quella domanda contro un Postgres vero.

## `Test Files 1 failed` con `Tests 0 failed` è un worktree senza `.env`

Un worktree nuovo si porta dietro il codice, non l'ambiente. Senza `.env`, `hooks.server.ts`
esplode a tempo di import — `new URL(publicEnv.PUBLIC_SUPABASE_URL)` su una stringa vuota è
`TypeError: Invalid URL` — e `src/hooks.server.test.ts` non arriva a collezionare un solo test.

**Segnale**: il riepilogo si contraddice — `Test Files 1 failed | 681 passed` accanto a
`Tests 7516 passed`, zero test rossi. Un file che fallisce senza test falliti non è
un'asserzione: è un modulo che non si è caricato. Cercare l'asserzione rotta è tempo buttato.

**Mossa**: `cp <checkout-principale>/.env .env` nel worktree, come già si fa con `node_modules`
(stessa famiglia di trappola, poco sopra in questo file). E prima di dare la colpa al proprio
diff: `git diff --name-only origin/dev...HEAD` sul file incriminato — se non lo tocchi, non è tuo.
## Chiudere una tabella alla sessione non la chiude a una chiave API

`20261114_*` toglie ad `authenticated` ogni scrittura su `orgs_members`, `api_keys`, `node_runs`…
e il percorso più largo restava aperto: `/api/v1/org/rows` con una chiave `feega_…` gira con la
service role (`org-data/auth.ts`), impone solo `org_id`, e un member con una chiave in scrittura
si metteva owner con un `update_row`. Nessuna policy lo vede, perché la service role non le legge.

**Segnale**: un tool generico che scrive «qualunque tabella dell'org» e un `authority.kind ===
'service'` nello stesso percorso. **Mossa**: dopo ogni grant/policy, cerca chi scrive la stessa
tabella con la service role (`grep -rn "createServiceRoleDb\|createAdminClient"` e i tool
generici) e chiudi anche lì — qui `SERVER_WRITTEN_TABLES` in `org-data/tables.ts`. E per provare
la policy vera, `npm run test:billing-rls` carica in pglite l'intera `supabase/baseline` più le
migration successive: bastano gli stub di `auth`, `storage`, `realtime`, `stripe`, un
`jsonb_matches_schema` finto e `vector(1536)` letto come `text`.

## Un errore di scrittura non ha lo stesso codice del suo gemello in lettura

**Segnale.** Un ripiego copiato dal codice di lettura non scatta mai: il caso che doveva coprire
arriva, e il tool risponde con l'errore grezzo invece che col rimedio. Qui: `insert_row` doveva
riprovare senza `brand_id` sulle tabelle che non ce l'hanno, la condizione era `code === '42703'`
copiata da `query`, e ogni insert su `profiles` moriva dicendo «la colonna brand_id non esiste».

**Cosa succede.** PostgREST risolve i nomi di colonna in due posti diversi. In un **filtro** li
manda a Postgres, che risponde **42703**. Nel **corpo di una scrittura** li cerca nella propria
schema cache, e risponde **PGRST204** (`Could not find the 'x' column of 'y' in the schema cache`)
senza aver mai interrogato il database. Sono lo stesso fatto per chi scrive il codice e due codici
diversi sul filo, e il secondo non esiste affatto nel percorso di lettura da cui si copia.

**La mossa.** La domanda «questa tabella ha quella colonna?» si scrive **una volta sola**, in una
funzione che accetta entrambi i codici. Scritta due volte diverge alla prima, e diverge in silenzio:
il ramo mai preso non fallisce, semplicemente non c'è. E il caso si prova col codice VERO — un client
finto risponde quello che gli si dice, quindi un test scritto sul codice sbagliato è verde per
costruzione.

## `head: true` su una richiesta PostgREST si porta via anche il corpo dell'errore

**Segnale.** Un rifiuto che non si riconosce: `{"error":"db_error","message":""}`, senza codice e
senza testo, su una chiamata che poco prima funzionava.

**Cosa succede.** `select('*', { count: 'exact', head: true })` è la forma ovvia per contare senza
trasferire righe — PostgREST manda un `HEAD` e il conteggio sta in `Content-Range`. Ma un `HEAD`
**non ha corpo**, e il corpo è dove PostgREST mette `{code, message, details, hint}` quando la
richiesta fallisce: `supabase-js` consegna un errore con tutti i campi vuoti. Il conteggio riesce
benissimo; è il fallimento a diventare muto, quindi la sonda sembra corretta finché tutto va bene.

**La mossa.** Contare con `count: 'exact'` e `.limit(1)`. Una riga di traffico è il prezzo di un
messaggio d'errore leggibile, e un rifiuto anonimo costa molto di più: non si riconosce, quindi non
si spiega, quindi il giro dopo è identico al primo.

## Un vincolo nuovo rende raggiungibile ogni `catch` muto sulla stessa tabella

**Segnale.** Una funzione che ha sempre funzionato comincia a perdere dati, e nel diff del giorno
in cui è cambiata non c'è. Il commit che l'ha rotta è quello che ha aggiunto un `CHECK` a una
tabella che quella funzione scrive — e quel commit, da solo, era corretto.

**Cosa succede.** `sync_products` cancellava il catalogo del brand e poi inseriva quello nuovo,
senza leggere l'`error` di nessuna delle due scritture:

```ts
await supabase.from('products').delete().eq('brand_id', brand.id);
await supabase.from('products').insert(products.map(...));
return json({ ok: true, platform, synced: products.length });
```

Per mesi è stato un difetto **latente**: l'insert passava quasi sempre, quindi il `delete` senza
rete non si vedeva. Poi sono arrivati i `CHECK` su `products` — `products_title_check`,
`products_url_check`, `products_images_shape`, `products_text_len` — e i titoli e gli URL li
prende uno scraper da un sito che non controlliamo. Un prodotto senza titolo, o con `example.com`
invece di `https://example.com`, adesso fa fallire l'insert; ed è un INSERT solo con tutte le
righe, che in Postgres è atomico: **una riga malformata su quaranta e non ne entra nessuna**. Il
catalogo è già cancellato, e la risposta dice `synced: 47`.

Nessuna delle due PR poteva vederlo. Quella dei vincoli guardava se i valori erano validi, non chi
leggeva l'errore quando non lo erano. Quella della sincronizzazione è di mesi prima, quando quel
fallimento non esisteva. **Le due cose si scrivono in PR diverse, da persone diverse, e la
combinazione non è il diff di nessuna delle due.**

**La mossa, in tre parti.**

1. **Quando aggiungi un vincolo a una tabella, cerca chi ci scrive senza leggere l'`error`.** È
   un `grep` sulla tabella, non una revisione: `from('<tabella>')` seguito da `insert`, `update`,
   `upsert` o `delete` di cui nessuno guarda l'esito. Quella lista è l'elenco dei difetti che il
   tuo vincolo ha appena reso raggiungibili, e va nella stessa PR o in quella subito dopo.
2. **Cancellare e riscrivere non si fa in quest'ordine.** PostgREST non ha transazioni, quindi
   `delete` + `insert` sono due viaggi e il fallimento del secondo lascia fatto il primo. Si
   inserisce prima e si cancella il vecchio dopo: un insert che fallisce lascia il catalogo di
   prima esattamente dov'era. Per un istante esistono entrambi gli insiemi — va verificato che
   nessun vincolo unico lo vieti e che i lettori siano `select`, ma un conteggio doppio per una
   frazione di secondo non si paragona a un catalogo perso.
3. **La riga malformata non deve far cadere le altre, e non si scarta in silenzio.** Il lotto che
   fallisce si ritenta riga per riga: chi passa entra, chi no torna al chiamante **col motivo che
   ha dato il database**. I vincoli non si riscrivono in TypeScript per filtrare prima — una
   regola scritta in due posti diverge al primo cambiamento della migration, e qui il posto giusto
   è uno solo: la migration li dichiara, Postgres giudica.

**Perché il test non è in vitest.** La suite mocka Supabase e un insert finto accetta qualunque
cosa, quindi il vincolo lì è verde per costruzione. Che i `CHECK` mordano davvero lo prova
`scripts/constraint-harness.mjs` contro un Postgres vero. Quello che invece vitest **può** provare,
ed è il difetto vero, è l'**ordine**: con la scrittura che fallisce, il catalogo di prima deve
essere ancora in tabella e la risposta non deve dire `synced`. Un test del solo percorso felice non
vede niente di tutto questo — è per quello che il difetto è arrivato fin qui con la suite verde.

---

## Un mock che finge il trasporto sbagliato è una suite verde su codice mai eseguito

**Il segnale.** Un test che mocka un fornitore e passa, ma impiega **secondi** invece di
millisecondi. Il tempo è la spia: se il mock intercettasse davvero, non ci sarebbe niente da
aspettare. Quei secondi sono la rete vera, chiamata da un ramo che nessuno stava guardando.

Successo due volte nella stessa sessione, sullo stesso file. Prima il commento in cima a
`craft-floor.test.ts` lo raccontava già: *«prima si fingeva `{ endpoint: 'google' }` — un endpoint
che il registro non sa produrre — e si leggevano i prompt dal ramo Google, che nessuna richiesta
poteva raggiungere»*. Poi di nuovo, spostando gli stessi test da kie a OpenRouter: la rotta finta
diceva `openrouter`, ma il bivio vero si sceglie **sul modello**, e nano-banana passa dall'API
immagini, cioè da un secondo trasporto che il mock non copriva.

**Cosa ha nascosto.** Il ramo non misurato tornava il render **senza passare da `review()`**,
mentre gli altri due lo chiamavano. Il cancello che blocca il logo del brand stampato su un capo
d'abbigliamento era scavalcato su ogni modello servito da quell'API. Il test che lo prende era
già scritto e già rosso — asseriva contro un mock che il codice non raggiungeva più, e nessuno
poteva vederlo finché il mock non è stato rimesso sul percorso giusto.

**La mossa.**

1. **Quando un bivio si sceglie su un dato e non sulla rotta, il test finge TUTTI i rami.** Un
   `route: () => 'openrouter'` non basta se poi è `imageModelSpec(model)?.openrouterImages` a
   decidere la porta. Fingerne uno solo misura il prompt del ramo che non è stato preso.
2. **Il tempo del test è un'asserzione implicita: leggilo.** Millisecondi = intercettato. Secondi
   = stai pagando una chiamata vera, e quello che credi di misurare non è quello che misuri.
3. **Quando due rami fanno la stessa cosa e uno ha un passaggio in più, è il ramo corto il
   difetto** — non la simmetria da ripristinare per eleganza. Qui `review()` mancava, e mancava
   sul ramo che stava prendendo tutto il traffico.

---

## `res.ok` non dice che una action ha salvato

**Il segnale.** Il client dichiara successo a ogni operazione, e la tabella resta vuota. Nessun
errore da nessuna parte: né in console, né nei log del server, né in Postgres. Scoperto solo
guardando il conteggio delle righe — 1 tela, 0 tile, dopo giorni di trascinamenti.

**La causa, in due strati che si coprono a vicenda.**

1. `fetch('?/move', { method: 'POST', body: fd })` **non è una chiamata a una action.** Senza
   l'intestazione `x-sveltekit-action`, SvelteKit lo tratta come l'invio di un form non
   potenziato e risponde **303 verso la pagina**. `fetch` segue i redirect da solo, quindi torna
   l'HTML della pagina con `res.ok === true`. La action non è mai stata invocata.
2. Anche invocandola, **una action risponde 200 anche quando rifiuta.** L'esito sta nel corpo
   (`type: 'success' | 'failure' | 'error'`), da leggere con `deserialize` di `$app/forms`. E
   rifiutare con `json({...}, { status: 400 })` non basta: è una `Response`, non un esito di
   action, e `deserialize` la legge come successo. Il rifiuto si dichiara con `fail()`.

**La mossa.**

- Una action chiamata a mano vuole **l'intestazione** e la **lettura del corpo**. Due cose, non
  una: con la sola intestazione si leggono i fallimenti come successi, con la sola
  deserializzazione si legge l'HTML di una pagina.
- **`res.ok` su una action non è un'asserzione.** Vale 200 quando salva, 200 quando rifiuta e 200
  quando non è stata nemmeno chiamata: i tre casi che serve distinguere sono esattamente quelli
  che confonde.
- **Il test che lo prende non è sul server.** `saveCanvasPositions` aveva dieci test verdi e
  funzionava: il difetto stava nel fatto che nessuno la chiamava. Quando una scrittura "non
  arriva", **conta le righe** prima di leggere il codice che le scrive — è la misura che dice se
  stai cercando nel posto giusto.

## Una rinomina globale spegne i valori che i clienti hanno già in mano

`anomalia.so` è diventato `dazero.co` con una sostituzione a testo su 562 file. Due punti non
erano prosa, e la sostituzione cieca li ha rotti senza che niente diventasse rosso.

**Il segnale.** Un `grep` del nome vecchio torna 0 e la suite non peggiora, ma un valore che
vive FUORI dal repo — una chiave emessa, un file in `~/.config`, un cookie, una riga già
scritta a database — continua a portare il nome vecchio. Nessun test lo vede, perché nessun
test possiede quel valore.

**La mossa.**

- **Un prefisso già emesso si aggiunge, non si sposta.** `cli-auth.ts` riconosceva `anomalia_`
  e, di fianco, `021_live_`: il prefisso di una rinomina precedente, tenuto apposta. La
  sostituzione ha riscritto il primo e lasciato il secondo, e ogni chiave in mano ai clienti
  sarebbe caduta in 401 — un guasto muto, perché un 401 sembra una chiave sbagliata, non una
  rinomina. La presenza di un prefisso legacy accanto a quello nuovo **è la prova che il
  problema si era già presentato**: leggila come tale invece di sostituirla.
- **Prima di sostituire, cerca i confronti su letterali**, non solo le occorrenze:
  `grep -nE "(startsWith|includes|===)\s*\(?\s*['\"][^'\"]*<nome>"`. Un letterale dentro un
  confronto è un valore che qualcuno possiede altrove; una stringa in prosa no.
- **Il minuscolo del marchio vale in prosa, non dove decide la lingua.**
  `class Anomalia < Formula` è diventato `class dazero < Formula`: Ruby vuole la costante
  maiuscola, e la formula Homebrew non è coperta da test perché non è codice che gira qui — si
  sarebbe rotta al primo `brew install`. Dopo una rinomina case-preserving, ricontrolla le
  posizioni dove la maiuscola è sintassi: dichiarazioni di classe, componenti, costanti.

### Un bucket Storage creato a mano nel dashboard non esiste sul prossimo progetto
Ogni run immagine del canvas falliva `store_failed`, sempre — il modello rispondeva (40-70s
reali), il deposito no. `select id from storage.buckets` sul progetto nuovo
(`klnswzhhgrqvbfjzioul`) tornava **zero righe**: né `brand-knowledge` (la cui migration,
`0021_brand_documents.sql`, è scritta per il database vecchio e non è mai stata riapplicata al
nuovo) né `canvas-assets` (mai avuta una migration — creato a mano nel dashboard secondo
MIGRATION_PLAN.md fase 2, lo stesso difetto che `20260905140000_storage_tenant_isolation.sql`
documenta già per `media` ed `email-assets`). Un `create bucket` dal dashboard vive SOLO su quel
progetto: la prossima volta che qualcuno punta il codice a un progetto Supabase pulito — un nuovo
ambiente, un branch di sviluppo, un progetto ricreato dopo un incidente — ogni scrittura che
presume quel bucket fallisce dal primo secondo, silenziosamente se l'errore non è propagato (v.
sotto). Segnale: OGNI operazione su un percorso torna lo stesso errore generico, e
`select * from storage.buckets` (letto in sola lettura, zero rischio) torna una riga in meno di
quante ce ne aspetti. Mossa: `insert into storage.buckets (...) on conflict do nothing` +
le sue policy vanno SEMPRE in una migration versionata, mai solo nel dashboard — è la stessa
regola di ogni altro oggetto dello schema, e qui costa un prodotto che sembra funzionare
(il turno termina, nessuna eccezione) e non produce mai niente.

**E l'errore di storage va propagato, non schiacciato su un token generico.** La catena
`storeBrandMediaBytes → storeDrawing → handOverImage/depositImage → runImageJob` restituiva
`{ error: message }` al primo livello e un `null` nudo a ogni livello sopra: un bucket assente,
una scrittura respinta dalla RLS e un campo del provider mancante finivano tutti sullo stesso
`store_failed`, e da UI erano indistinguibili. Mossa: ogni funzione che può fallire per più di un
motivo torna QUALE motivo, fino al punto che lo scrive per chi guarda — un token enum senza un
messaggio accanto è debuggabile solo da chi ha il database aperto.

### Un `select`/`insert` su una colonna non ancora migrata risponde 42809, non 42703
Il loop mode aggiungeva `nodes_connections.mode` — pensata, testata, scritta in una migration
(`20260923_loop_nodes.sql`) — e il codice la leggeva/scriveva già, prima che qualcuno applicasse
quella migration. Ogni apertura della tela finiva 500: non il 42703 ("colonna inesistente") che
ci si aspetterebbe, ma **42809**, perché Postgres ha una funzione aggregata ordinata che si
chiama anche lei `mode` — `select ... mode` senza la colonna risolve sul nome della funzione, non
su un errore di colonna mancante. Lo stesso identico guasto sarebbe stato invisibile a un
`grep` per "colonna non esiste": il messaggio non lo dice.

Segnale: un `SELECT`/`INSERT` che nomina esplicitamente una colonna appena aggiunta a una
migration rompe OGNI riga letta da quella tabella, non solo quelle che userebbero il campo nuovo
— e se il nome scelto coincide con una funzione SQL, l'errore mente sulla causa.

Mossa, diventata regola per il resto del task: **il codice vivo non dipende MAI da una
migrazione non ancora applicata.** Si scrive la migration, si scrive il repo/adapter che la
userà, ma la SELECT/INSERT reale resta com'era (default sicuro, es. `mode: 'fixed'` sempre)
finché la migration non è confermata applicata — con i test che coprono il comportamento nuovo
marcati `it.skip('... [in attesa di <nome_migration>.sql]')`, non cancellati: il nome della
migration nel titolo del test è quello che dice a chi la riattiva cosa sbloccare. `node scripts/
schema-drift-check.mjs` confronta col database VERO prima di ogni commit che tocca lo schema —
va eseguito prima di fidarsi che una colonna nuova sia già leggibile, non dopo che va in
produzione.

### Una guardia `auth_org_ids()` in una funzione SECURITY DEFINER azzera le chiamate del server
Segnale: una RPC restituisce 0 o vuoto con la chiave di servizio, e il dato vero nella tabella c'è
(il saldo crediti era 0 con 1.000.000 di crediti a ledger, e ogni generazione veniva rifiutata per
"crediti esauriti"). `auth_org_ids()` legge l'utente dal JWT: con la service-role non c'è utente,
l'insieme è vuoto, la condizione è sempre falsa. Mossa: la guardia diventa
`(auth.role() = 'service_role' or _org_id in (select auth_org_ids()))`, e si verifica nei due
sensi: il server vede il dato, un utente estraneo (`set local role authenticated` + claims) no.
Leggere sempre la definizione IN PRODUZIONE (`pg_get_functiondef`), non il file: questa guardia
era stata aggiunta al database e mai scritta in una migration del repo.

### `Cannot find module '@dazero/…'` o di un pacchetto transitivo dopo un `bun install`
Segnale: il dev server e metà della suite muoiono su `@dazero/api-contracts`, `intl-messageformat`
o simili, e `node_modules/.bun/` esiste. Bun 1.3 in un repo con `workspaces` installa con il
linker "isolated": collega solo le dipendenze dichiarate, quindi spariscono i workspace (la root
non li dichiara) e ogni transitivo importato direttamente. Mossa: `bunfig.toml` fissa
`linker = "hoisted"`, poi `bun install`. Non aggiungere dipendenze una per una: è il layout, non
il codice.

### Edit non committati nel working tree condiviso finiscono nel commit di un altro agente
Segnale: più agenti lavorano nello stesso checkout (non un worktree a testa), e `git status`
mostra file di un altro agente accanto ai propri — nessuno stash coinvolto, basta che i tuoi
edit restino non committati mentre lui fa `git add`/`commit` prima di te. Mossa: committare il
proprio lavoro presto e per file espliciti (`git add <path...>`, mai `-A`/`.`), e prima di ogni
commit lanciare `git diff --cached --name-only` come comando SEPARATO e leggerlo — se compare un
file che non hai toccato, esce dallo staging prima del commit, non dopo.

### Un pathspec con `[` o `]` (le rotte dinamiche di SvelteKit) puo' non far match, in silenzio
Segnale: `git add src/routes/p/[projectId]/c/[canvasId]/+page.svelte` non da' errore ma il file
resta fuori dallo staging — git tratta `[...]` come una character class glob, e `projectId` non
la soddisfa mai. Mossa: `git add ':(literal)src/routes/p/[projectId]/c/[canvasId]/+page.svelte'`
— il prefisso `:(literal)` disattiva il glob e fa matchare il percorso byte per byte.

### Un modulo client-safe dentro `$lib/server/` rompe la build, non un test
`import { billedCreditsFor } from '$lib/server/credit-ladder'` in `ads-fee.ts` (universale,
importato da un `+page.svelte`) — nessun test lo copre perché ogni test lo importa lato server,
dove la guardia di SvelteKit non gira. In produzione la build fallisce ("Cannot import
$lib/server/credit-ladder.ts into code that runs in the browser") e il deployment non nasce mai:
il 500 `FUNCTION_INVOCATION_FAILED` che l'utente vede è l'alias che punta a un deployment
inesistente, non una funzione che crasha a runtime. Segnale: `vercel inspect <url> --logs` mostra
l'errore `vite-plugin-sveltekit-guard` durante `npm run build`, non uno stack a runtime; l'unico
deployment "Production" è in stato Error. Mossa: `credit-ladder.ts` non ha segreti — è prezzo
puro (costanti + funzioni) — quindi va spostato fuori da `$lib/server/` (`$lib/credit-ladder.ts`)
invece di duplicare la logica lato client. Prima di mettere qualcosa sotto `$lib/server/`,
chiedersi se un componente lo importerà mai: se sì e il contenuto è client-safe, non ci va sotto.

### Una pagina dà 500 su Vercel e in locale no: `ReferenceError: DOMMatrix is not defined`
Segnale: nei log di produzione (`vercel logs <deployment> --json`, in streaming: vanno aperti PRIMA
di ricaricare la pagina) un `ReferenceError` di un'API del browser dentro `node_modules/pdfjs-dist`
(o simili), mentre si carica il modulo della rotta. Una libreria per PDF importata in cima a un
modulo server la carica all'avvio della funzione, e in Node `DOMMatrix` non esiste. Mossa:
`await import('libreria')` dentro la funzione che la usa, e un test che importa il modulo e
verifica che la libreria non si carichi.

### Un indice unico PARZIALE non può mai essere il bersaglio di un upsert PostgREST — `42P10` anche quando l'indice esiste
`upsertNodeProducts`/`insertBrandProducts` chiamavano `.upsert(rows, { onConflict:
'node_id,platform,external_id' })`, e ogni sync di un nodo `products` tornava 500 con `42P10:
there is no unique or exclusion constraint matching the ON CONFLICT specification`. L'indice
ESISTEVA — verificato via SQL diretto (`pg_indexes`), e un `INSERT ... ON CONFLICT (node_id,
platform, external_id) WHERE node_id IS NOT NULL` via connessione Postgres diretta risolveva
senza errore. La stessa identica lista di colonne via `supabase-js` (cioè via PostgREST)
falliva comunque. La causa: PostgREST genera SEMPRE `ON CONFLICT (colonne) DO UPDATE` senza
`WHERE`, e Postgres fa combaciare un `ON CONFLICT` solo con un indice la cui definizione è
IDENTICA — un indice parziale non matcha mai quella forma, qualunque sia il nome o le colonne.
Segnale: `42P10` da `supabase-js`/PostgREST anche dopo aver confermato che l'indice esiste ed è
scritto giusto via SQL diretto — la discrepanza tra "SQL diretto passa" e "REST fallisce" è la
prova che il problema è la clausola `WHERE`, non l'indice in sé. Mossa: un indice unico dietro
un `onConflict` chiamato da `supabase-js`/PostgREST non può MAI essere parziale — se la
protezione serve solo quando una colonna non è nulla, un indice pieno basta comunque, perché
Postgres non considera mai due NULL uguali in un indice unico normale: la partialità qui non
aggiungeva niente che l'indice pieno non desse già.

## Un `upload` con `upsert: true` chiede SELECT e UPDATE, non solo INSERT
Segnale: `new row violates row-level security policy` su un upload a un percorso per cui la
policy INSERT c'è ed è giusta. Lo Storage fa `insert ... on conflict do update`, e Postgres
valuta anche le policy SELECT e UPDATE — anche al primo caricamento, senza conflitto. Mossa: per
ogni cartella scritta con `upsert: true`, una policy SELECT e una UPDATE (using + with check)
accanto alla INSERT. La suite non lo vede: il fake dello storage risponde sempre ok.

## Green locally, red in CI: the test was reading `.env`

**Signal:** a test passes on your machine and fails in CI with "not configured", or a spy "called 0 times" where the code quietly took a fallback. SvelteKit loads `.env` into `$env/*` for Vitest too, so local runs see real keys that CI never has.
**Move:** reproduce with `.env` set aside (`mv .env .env.x`, run, move it back), then mock the boundary that reads env (`craft-model`, `createAdminClient`) or move the env read inside the fail-open `try`.

## Production logs show fixture ids (`org-1`) failing a uuid cast

**Signal:** Postgres logs `invalid input syntax for type uuid: "org-1"` in bursts that match
someone's test run, not user traffic. Vitest loads `.env`, and a fail-open path (credit gate,
brand lookup) sent the fixture to the live project without failing the test.
**Move:** `src/test/no-live-supabase.ts` fails any test that reaches `*.supabase.co`; mock the
boundary it names (`gateOrgAiActionForForm`, `createAdminClient`, `orgCreditBalance`).

## Supabase Storage `createSignedUrls` (batch) silently ignores `transform`

**Signal:** a thumbnail request via the batch signer returns full-size bytes, no error, no type
error either (the installed `storage-js` types don't even declare `transform` on the batch
overload — only on `createSignedUrl` singular). Only a real curl of the returned URL, comparing
byte sizes, catches it; a green test against a mock never would.
**Move:** sign per-path in parallel with `createSignedUrl` when a thumbnail transform is needed;
reserve the batch call for full-size, no-transform signing. `signThumbnailUrls`
(`src/lib/server/media-thumbnails.ts`) is the one place that decides which.

## `npm run db:types` truncates `database.types.ts` on auth failure

**Signal:** the file is 0 lines after a failed `db:types` run in a sandbox with no Supabase
access token. `> file` opens and truncates the file before the command runs, and
`supabase gen types` fails after that — the shell redirect wins the race, not the command.
**Move:** `git checkout -- src/lib/database.types.ts` before editing by hand when `db:types`
fails; never trust the file's presence after a failed run without checking `git status` first.

## A partial save still reverts someone else's field

**Signal:** after a burst of edits a key another writer changed (`refId`, `runId`) is back to
an older value, while other keys from the same writer survived. The client diffed the
optimistic `next` against the last server-confirmed data: a caller that passes the whole gen
state carries a stale `refId`, and that diff sees it as a change.
**Move:** diff `next` against what the tile showed when the user acted (the user's intent);
use the server-confirmed data only as `base` for the same-key conflict check.

## A "no paths, nothing to do" check moved past the eager call it was guarding

**Signal:** a real signup path that never needed storage (no reference images this turn) throws
inside a helper that touches `db.storage`, caught by an outer try/catch far away — a `done`
outcome quietly becomes `refused`, and the failing assertion is nowhere near the actual cause.
Only a test whose fake db has no `.storage` at all catches it; one with an empty-but-present
`.storage` stub would pass and hide the bug.
**Move:** when refactoring `if (!input.length) return empty` out of several call sites into one
shared function, check whether any call site still builds the expensive/unavailable-in-tests
argument (a bucket, a client) BEFORE calling the shared function — pass a factory (`() => X`)
instead of `X`, so the empty check can run before that argument is ever constructed.

## A real check against `vite dev` shows no change after an edit

Signal: a server-side edit (a tool, a port) has no effect in agent turns, and nothing new lands in
storage, while unit tests pass. The dev server kept the old module for turns running in the
background. Move: restart `vite dev` after server edits before trusting a real-check run.
In a worktree under `.claude/worktrees/` the watcher sees no edit at all, client files included
(the path has a dot folder): `curl` the module from the dev server and grep the change before
blaming the code. Also check who owns port 4173: `reuseExistingServer` runs your specs against
another worktree's server (`lsof -a -d cwd -p <pid>`). Move: own port (`E2E_BASE_URL`), restart
after every edit.

## `/login` answers 500 on a worktree dev server with a symlinked `node_modules`

Signal: `Cannot find module '.../intl-messageformat/lib/src/core'` in the vite log; every
real-stack e2e times out on the login placeholder. Cause: through the symlink vite SSR loads the
package's ESM `module` entry. Move: `npm ci` in the worktree before a real-stack run.

## A worktree dev server keeps serving the old module

**Signal:** edits to a `.svelte` or `.ts` file change nothing in a Playwright run against `vite dev` started in a worktree; `curl localhost:PORT/src/...` shows the old source; before/after A/B runs agree because both ran the same stale code. **Move:** restart the dev server for every variant (`scripts/bench/editor-scrub.ts` runs against a fresh one) and grep the served module for a marker before trusting a comparison.

## A worktree dev server ignores your edits

**Signal:** a `console.log` you just added never shows; `curl` of the module from vite lacks it. **Move:** vite does not watch files under `.claude/worktrees/`; restart the dev server after every edit.

## `npx prettier --write` rewrites whole files

**Signal:** a small diff becomes thousands of lines, single quotes turn double. **Move:** the repo has no prettier config; never run prettier. Lost edits staged once survive as unreachable blobs: `git fsck --unreachable --no-reflogs`, match by identifier set.

## An agent worktree's dev server serves old code for files it already loaded

**Signal:** a new file shows up in the browser but your edit to an existing module (a `.svelte` the page already imported) does nothing, no error. **Cause:** `server.watch.ignored` skips `**/.claude/worktrees/**`, so Vite never invalidates anything inside a worktree. **Move:** restart the dev server after editing an existing module; new files are fine.

## A migration-only PR leaves derived files stale and `dev` red

Signal: CI `test` fails on `query-tool.test.ts` (query-tables.ts), `write-tool.test.ts` (write-rules.ts) and `cli/lib/contracts.test.ts` right after a PR that only adds a migration. Cause: those files are generated from the migrations and the PR never regenerated them. Move: `node scripts/query-tables-from-migrations.mjs --write && bash cli/scripts/sync-contracts.sh`, commit the four files with the migration.

## Unit tests fail in a worktree only after a demo or e2e run copied `.env` into it

**Signal:** `robots.txt`, `sitemap.xml`, `credits` and `/api/v1/motion/[nodeId]/embed` server tests go red in a worktree that was green, with no code change near them. **Move:** a worktree has no `.env`; copying the main one in to run a demo or the dev server makes `$env` values real and those tests read them. Move `.env` aside (`mv .env .env.bak`) for the unit run, put it back for the demo, and delete it with the worktree.

## Worktree tests resolve @feega/* from the main checkout

Signal: a test of code under `packages/` hangs or ignores your edit in a worktree whose `node_modules` is a symlink; `svelte-check` says the new module does not exist. Cause: `node_modules/@feega/*` are relative symlinks, resolved from the real path, so they point at the main checkout. Move: a scratch vitest config that merges `vite.config.ts` and aliases `@feega/motion-core/(.*)` to `packages/motion-core/src/$1` (and a scratch tsconfig with the same `paths` plus `$lib`); do not commit them.

## A new column written before its migration breaks every write, silently in Vercel

**Signal:** every save shows "The server failed to save this change", Vercel logs are empty, `schema-drift-check` lists an unapplied migration. **Move:** new optional columns/RPC args are written with a fallback (retry without on PGRST202/PGRST204/42703), and `handleError` must `console.error` — Sentry's wrapper alone shows nothing in Vercel. Migrations merged to `dev` are applied to production (which `dev` uses) before the user tests `dev`.

## A probe script outside the worktree runs old package code

**Signal:** a fix to `packages/motion-core` passes its unit test, but a `vite-node` script you keep in the scratchpad still prints the old numbers, and a debug log you add never shows. **Move:** imports such as `@feega/motion-core/...` resolve from the nearest `node_modules` up the script's path, which may be a stray install, not your worktree. Keep probe scripts inside the worktree (an ignored folder) so they resolve the code you are editing.

## A dev server started inside an agent worktree never reloads

**Signal:** `vite dev` runs from `.claude/worktrees/<agent>`, a source edit is on disk, yet the served module (`curl` its URL) still lacks it and debug logs never print. **Move:** `vite.config.ts` ignores `**/.claude/worktrees/**` in the watcher, which matches every file of that checkout. Restart the server after each edit, or start it with a scratch config that spreads the repo config and replaces `server.watch.ignored`.

## A dialog that closes itself before reading its props throws in silence

**Signal:** clicking the action in a dialog closes it and nothing happens; `pageerror` says `Cannot read properties of null (reading 'history')`, no network request, no notice. **Move:** the handler called `onclose()` and then read props derived from the dialog's own state (`session`, `doc`); closing unmounts the component and the props turn null. Read and compute everything first, close last (`insertThenClose`); capture what a later `await` needs before closing.

## A derived reruns on every tick although none of its inputs changed

**Signal:** a `$derived` (or a template expression with a call) runs about once per camera tick while an `$effect` watching each of its inputs sees them change a handful of times. **Cause:** Svelte 5 (5.56 and 5.57) keeps a derived's write version when it recomputes to an equal value; once one input changed while its value did not, `is_dirty` finds that input newer on every later `MAYBE_DIRTY` mark and reruns it. Marks travel through deriveds: any derived that reads `view` (`tier`, `labelZoom`, `liveCode`) marked the whole card and frame graph on each tick. **Move:** a camera-driven value that feeds other state is plain `$state` written by `$effect` (it bumps only when the value changes), never a `$derived` of `view`. Not `$effect.pre`: it runs at its declaration, so a `const` declared further down the script is still in its TDZ and the component throws on mount. To find the source, hook `internal_set` in the prebundled Svelte chunk (`.vite-deps/deps/chunk-*.js`, restart the server) to record written sources, then walk `.reactions` from each to the rerunning derived. Guard: `a pan after a change that left the waiting count alone walks none of them` in `core-frames-camera.svelte.test.ts`.

### `svelte-check` dies in a worktree with an esbuild goroutine dump

**Signal:** `npx svelte-check` in a `feega-wt/` worktree prints `Error while loading config at …/packages/feega-motion-react/example/vite.config.ts` and a Go stack, exit 0, no diagnostics. **Move:** it is the example's config failing to load, not your code; type-check the TypeScript with `npx tsc --noEmit -p tsconfig.json | grep <your paths>` and let a dev server compile the `.svelte` files you touched (open the page), then trust CI's check.

## A dev server spawned by feega outlives it

**Signal:** `ps` shows `npm exec vite dev --port <n>` with parent pid 1 after the feega server stopped; the desktop app needs its SIGKILL fallback to close the local server. **Move:** a non-detached child keeps the parent's event loop alive and does not die with it, and `child.kill()` reaches only the npm wrapper. Spawn through `spawnGroup` (`code-import/dev-children.ts`): own process group, `kill(-pid)` on release, exit and signals, pid file for the next start. Test with a fake `npm run dev` that spawns a grandchild, and assert the grandchild's pid is gone.

## A browser run on a worktree dev server goes strange the moment a file is saved

**Signal:** mid-run the page loses state (a pending import shows nothing, a panel vanishes, a map entry is missing), and the dev server log shows `page reload .svelte-kit/generated/client/...` at the same second as an edit to any file in the worktree, docs and changelogs included. **Move:** never edit the worktree while a Playwright run drives its dev server; write notes and PR text in the scratchpad, edit after the run, and redo the run from a fresh canvas file.

## A CI audit matrix holds runners for hours when one row wedges the page

**Signal:** `ci.yml` `test` sits queued while `audit (…)` jobs run past an hour; the audit log shows the same `locator.click: Timeout 3000ms exceeded ... waiting for element to be visible, enabled and stable` on every row, about 2 minutes apart. **Move:** a run that is not required must still be bounded: `timeout-minutes` from a measured run, `max-parallel` on the matrix, and a circuit breaker in the spec (`unreachedRows` in `inspector-audit.spec.ts`) so one wedged page fails the rest at once instead of timing out row by row.

## A service-role credential carries no role unless the request re-derives it
**Signal:** a token row (`api_keys`) is checked for hash, revocation and expiry, then the request runs on the service-role client. RLS role rules (viewers read-only) do not apply, and a demotion or removal changes nothing for the token. **Move:** derive the effective scopes from the holder's current membership on every request (`scopesOfHolder`); never trust what was stored at mint time.

## A worktree sees the main checkout's workspace packages, and `vite dev` misses in-place edits

**Signal:** a test for an edited `packages/*` file keeps seeing the old schema (zod `.strict()` rejects a new field) although the worktree file is right; or a dev server keeps serving a styled component as it was before a `perl -pi` edit. **Move:** make `node_modules` a real directory of symlinks and point `@feega/*` at the worktree's own `packages/` (a plain symlink to the main `node_modules` resolves them in the main checkout); restart `vite dev` after a scripted edit, it does not always notice a replaced file.

## `wrangler dev` answers 404 on every `<sid>.localhost` request

**Signal:** the relay returns its own `not found` for `http://<sid>.localhost:8799/` while `env.VISITOR_BASE` is set. With `routes` in `wrangler.toml`, local mode rewrites `request.url` and `Host` to the first route's host, so the sid never reaches the Worker. **Move:** `wrangler dev --local --infer-origin-from-routes false`.

## A Workers test WebSocket delivers binary frames as Blob

**Signal:** a test peer gets `event.data` as an object with no `byteLength` and every decoded frame is `null`. **Move:** set `socket.binaryType = 'arraybuffer'` before `accept()` in the test harness.

## Feega Inspect

### Every file read in `fileEdits` answers null though the file exists

**Signal:** an edit or a project-wide rewrite says "not named in any source file" / "not a file inside the workspace" in the panel harness, while the same code passes in unit tests. **Move:** `inside(root, path)` compares against `normalize(root) + sep`, so a root with a trailing slash never matches. Pass the app root without the trailing slash (`fileURLToPath(new URL('../fixtures/vite-react', import.meta.url))`).

## The preview opens a stranger's server: a planned port is not a served port

**Signal:** the preview or the status-dot menu shows a port that is not the one the dev server prints. A free port is probed, released, then the framework starts (Astro and Nuxt step to the next port when it is taken); a readiness check that accepts "something listens on the planned port" accepts the stranger. **Move:** readiness takes the port from the server's own printed URL; the planned port counts only when the listener's cwd is the app. The menu derives from the one URL the preview loads, never from the plan.

## A fixture package.json changes by itself after the first run

**Signal:** a framework e2e fails with `package.json` in the changed files. React Router adds `isbot` to the app when it is missing, and the test cleanup then reverts your uncommitted fixture edit. **Move:** declare the dependency the framework wants in the committed fixture, and commit fixture edits before running the e2e.

## Astro compiler offsets are UTF-8 bytes

**Signal:** raw `data-feega-src="..."` shows as visible text in the middle of words on an Astro page, only after the first non-ASCII character (`·`, `€`, accents) in the file. **Move:** convert `position.start.offset` from bytes to string indices before inserting, and keep a non-ASCII case in the Astro stamping test and fixture.

## A reversible toggle that writes into the shared rule is not reversible

**Signal:** Hide then Show leaves a diff (`- display: flex;`): the toggle overwrote a declaration the user authored, and the inverse can only delete it. **Move:** a toggle writes its own override (inline style for Hide) that the inverse removes, never the property of the rule; test it as hide then show leaving the file byte-identical.

## Problem badges stay on screen after the page reloads

**Signal:** the orange badges stay where they were while the preview scrolls. A reload (Vite, or the page itself) builds a new document and a new follower; the editor still thinks it is following, so it never asks again, and scroll updates have nowhere to land. The selection outline still moves, because a wheel scroll re-inspects it. **Move:** on a ready that arrives while already bridged, forget the old follows and ask the new page to follow the same elements (`problemTracking.drop`).

## The selection box floats after a Library insert

**Signal:** after inserting a section, the old selection outline stays fixed on screen while the preview scrolls. The insert adds an import above the markup, the selected element's `data-feega-src` line shifts, the tracker finds nothing and sends a null rect, and the page bridge dropped null rects. **Move:** a null rect is a message, not noise: forward it and hide the outline (`page-bridge.test.ts`).

### Un bundle ESM con dentro Babel muore al primo `require` dinamico
Segnale: `Dynamic require of "x" is not supported` quando il launcher carica `vite.js` appena
`react-docgen` entra nel bundle. Mossa: banner esbuild con `createRequire(import.meta.url)` e i
`@babel/preset-*` esterni (non servono a runtime). Provare il bundle con un `import()` vero,
non solo con la build.

## Astro dev keeps the old CSS after an edit that adds a class and its rule

**Signal:** on an `.astro` component the rule is in the file, the served HTML has it, yet the browser shows the old value even after reload. The `?astro&type=style` module Vite serves to the browser lacks the rule and overwrites the server-rendered `<style>`. **Move:** Astro refreshes that module only when the change is style-only against the last compiled copy; a markup change plus a style change in one write is not. Write the markup first, let the page compile, then write the style (`markupFirst`, `settle` in `fileEdits`).

## The focus tab is blank on Next.js and React Router

**Signal:** the focus tab opens empty and Layers lists nothing. Next has no `/__feega/mount` route (404 page loads, no status ever arrives); React Router's Vite plugin throws "can't detect preamble" before the mount runtime starts. **Move:** a mount that never reports must still fall back: the mount page posts `failed` from a capturing `error` listener installed before the module, and the tab falls back when the loaded page lacks the `feega.nested-host` marker. Check each framework in `inspect/test/focus-shots.mts`.

## Nuxt focus tab always falls back to the snapshot

**Signal:** `/__feega/mount` answers 404 on Nuxt while Vue and Svelte on plain Vite mount fine. **Move:** Nuxt's own server answers before the Vite middlewares that `feegaSource` registers, so the mount routes are unreachable; the tab falls back by design. Serving them there needs a Nitro dev handler in the Nuxt layer.

## Screenshot of one element comes out without its own background

**Signal:** the selection crop shows the page colour where the element has its own background, while the whole-tab shot is right. **Move:** `backgroundColor` in `modern-screenshot` is painted on the cloned root, so on an element it overwrites the element's own background. Pass it only for the whole tab (`captureTab` in `packages/source-map/src/capture.js`). Check capture changes in a real browser, not jsdom.

## An ACP `mcpServers` entry with a bare `node` is refused

**Signal:** the agent answers `-32602` to `session/new`. **Move:** `command` must be an absolute path: use `process.execPath` with `ELECTRON_RUN_AS_NODE=1` (`editorMcp` in `inspect/src/host/ai/editor-mcp.ts`), which also runs inside the VS Code extension host.

## Worktree tests cannot find `@feega/*` or the ACP sdk

**Signal:** `Failed to load url @feega/live-edit/...` in a new worktree whose `node_modules` is a symlink to the main checkout. The symlinks under `@feega` resolve to the main checkout's `packages/`, which may be another branch and lacks the new modules. **Move:** make `node_modules` a real folder of per-entry symlinks and link each `@feega/<name>` to this worktree's `packages/<name>`; install missing dependencies such as `@agentclientprotocol/sdk` outside the repo and link them.

## `npx feega` attaches to itself

**Signal:** the log says "attaching to the dev server already running on http://localhost:N/" with no dev server running, and the editor shows "The page has no Feega source map". **Move:** the editor's own listener runs in the CLI process, in the app folder; `portsServing` excludes only spawned child pids, so it must also exclude `process.pid` (`inspect/src/host/listener.ts`).

## Design mode follows links after a text edit that never ended

**Signal:** in Design mode a click navigates the preview instead of selecting, and reload does not help. **Move:** the click overlay is hidden while `editing` is true; every way a text edit can end without a change (Escape, a double click on an element with no source) must reply `TEXT_CANCEL`, or the overlay stays gone and clicks reach the page (`editText` in `packages/source-map/src/bridge.js`).

## Components variants do nothing in the open component

**Signal:** clicking Long text or Empty in the Components list leaves the preview on the seeded `title` and `Text`. **Move:** with the canvas unreleased, the open component is the only preview and it renders `mount.values`, not `ExampleProps.propsOf`; every choice or edit must flow through `focusValues` into `mount` (`showChosenProps` in `inspect/src/webview/App.svelte`).

## Inspect e2e shows old bridge code

**Signal:** a fix in `packages/source-map/src` has no effect in an e2e run; the app's `node_modules/.feega-inspect/*.js` lacks it. **Move:** that folder is rewritten on every `startDev`, so a copy of the app shared by name with another agent gets clobbered by the other worktree's launcher; use a uniquely named copy and kill the dev servers a failed run left behind.

## Two processes, one temp file

- **Signal:** `ENOENT ... rename 'x.json.tmp' -> 'x.json'` in e2e, only sometimes.
- **Move:** a write-then-rename shared by several processes needs a temp name unique per write (pid + random), not `${path}.tmp`; an in-process queue does not serialize other processes.

## Two Layers rows with the same source

- **Signal:** a Layers subtree renders empty (chevron open, no children) once a parent holds two rows with the same source that are not folded into a count.
- **Move:** the `#each` in `LayersTree.svelte` keys by source and instance; a key by source alone throws `each_key_duplicate` and Svelte drops the block.

## `code` missing from PATH on a Mac with VS Code

- **Signal:** an editor action does nothing outside the extension; the host printed the path to a stdout nobody reads.
- **Move:** the `code` shell command is opt-in; launch steps fall through to the CLI inside `Visual Studio Code.app`, then the `vscode://file` URL, then the OS opener.

## A webview import that reaches `node:path`

- **Signal:** the e2e matrix fails at `inspect/build.mjs` with `"normalize" is not exported by "__vite-browser-external"`, while unit tests are green.
- **Move:** the webview bundle may import only modules free of Node built-ins. A value (an enum) imported from a `live-edit` module that itself imports `css-tokens` drags `node:path` in. Keep the enum in its own file (`design-kind.ts`) and `node inspect/build.mjs` before pushing a webview change.

## "Dev server stopped" with a server that printed its Local URL

- **Signal:** the editor shows `Dev server stopped` and the log tail holds a warning with `Cannot find module` (paraglide `PluginImportError`), yet the dev server printed `Local:` and kept running.
- **Move:** the start loop in `inspect/src/host/ready.ts` gives up on a failure line only when the process has exited or never listens: a matching warning on a live server is not a crash. In Cloud the VM cannot `import()` a data URL, so `after-install.ts` makes `@inlang/sdk` load plugins from a file; otherwise no messages compile and every page is a 500.

## A new docs page needs its cover

- **Signal:** the `web-docs` job fails with `missing .../covers/<page>.png`.
- **Move:** run `node --experimental-transform-types landing/scripts/docs-covers.ts`, then `git checkout -- web-docs/public/covers` for every cover that is not the new page: the generator rewrites all of them.

## An editor bundle with an unresolved import builds green and renders blank

- **Signal:** Cloud opens, the log reaches `ready`, the editor frame stays empty (no bottom bar on a phone), and the page console says `Can't find variable: badgeOf`. `inspect/build.mjs` only warns `"x" is not exported by "y"`, and unit tests never load the `.svelte` files.
- **Move:** `inspect/src/webview/svelte-imports.test.ts` checks every named import a component takes from a sibling `.ts`. When a rename "fixes the build", re-read the import line: the rename of a helper had also rewritten the import of an unrelated one.

## Tailwind 4 in Cloud renders unstyled: the VM's WASI readdir loses entries

- **Signal:** a Tailwind 4 project in Cloud shows plain HTML. The dev server is fine and `app.css` is injected, but it ends in an empty `@layer utilities;`. In the VM, `new Scanner({ sources: [{ base: '/app', pattern: '**/*' }] }).scan()` from `@tailwindcss/oxide` lists 3 files instead of hundreds.
- **Move:** fixed in our Vivari fork (`andreabuttarelli/web-runtime`, `fd_readdir` fills the buffer), consumed as the tarball in `vendor/`. A new Vivari bump means rebuilding the fork and replacing the tarball; keep the fix in it, the hot-patch is gone.

## `node npx/build.mjs` fails with a wall of `Cannot find base config file`

- **Signal:** `inspect/build.mjs` dies in a Svelte step in a fresh worktree.
- **Move:** `npx svelte-kit sync` first, as `prebuild` does; then `node npx/build.mjs && node scripts/cloud-vm-assets.mjs`.

## A share loads forever and the host has no dev server child

- **Signal:** the visitor's editor says "Loading the page…" over a blank page. The host has no dev server child; `feega: attaching to the dev server already running on …` is in its log, and that port answers 401 with no `x-feega-server` header (a preview proxy of an older Feega still running).
- **Move:** `verdictOf` refuses any candidate answering 401 (`Verdict.Refusing`), and `shareSession` refuses to share while the app does not answer. Kill the old `npx feega` that owns the stale port.

## A Svelte class named like a Tailwind utility moves the element out of the layout

- **Signal:** a table cell sits on top of its neighbour, `getComputedStyle` says `position: fixed`, and the markup has `class="role fixed"`.
- **Move:** Tailwind utilities (`fixed`, `static`, `hidden`, `block`) apply to any element that carries the class. Name component classes after what they are (`label`), never after a CSS value.

## A Playwright "warm reopen failed" in Cloud: the service worker bypasses `context.route`

- **Signal:** the second open in one browser context fails right after "fetching the repository" (`/api/cloud/repo` answers 500 or 401), while the first open passes. The page of the second open is controlled by the Vivari service worker, and Playwright routes do not apply to requests it handles.
- **Move:** do not fake the API with `context.route`. `scripts/cloud-matrix.mjs` fronts the app with a local proxy that answers the private tarball and the dashboard bootstrap, so cold and warm opens see the same server. A warm failure that survives the proxy is real.

## The Cloud build id was `0.3.0+dev` in production, so persisted VM data never expired

- **Signal:** `curl https://oh.feega.app/_app/version.json` returns the same version after every deploy (`vercel build` in GitHub Actions has no `VERCEL_GIT_COMMIT_SHA`). `clearedForBuild` compared that string, so the OPFS and IndexedDB data of an older Vivari build stayed for returning users.
- **Move:** the id is a hash of `node_modules/@vivari/core/dist/assets` (`scripts/cloud-asset-version.ts`, `VITE_CLOUD_ASSET_VERSION`), and a change also unregisters the service worker and drops the `vv-` caches. Never key persisted data on the SvelteKit `version`.

## Safari's `error.stack` has no message: an error screen with only frames

- **Signal:** the Cloud error screen of an iPhone shows `fetched@...` lines and no sentence. `log(error.stack)` printed the message on Chrome only.
- **Move:** `causeOf` (`boot-error.ts`) keeps the message apart from the frames; the screen shows `causeLine` first. A boot failure is also POSTed to `/api/cloud/boot-failure` and logged as `cloud boot failure` in the Vercel runtime logs.

## `docs-covers.ts` rewrites every cover, so one new docs page shows 100 changed PNGs

- **Signal:** after adding a docs page and running `node --experimental-transform-types landing/scripts/docs-covers.ts`, `git status` lists every `web-docs/public/covers/**` file as modified.
- **Move:** keep only the new page's `.png` and `.webp`; `git checkout -- web-docs/public/covers` restores the rest, and untracked files survive it.

## A spec named a table and a column the old product already owned

- **Signal:** a spec says "new `projects` table" and "`share_sessions.project_id` nullable"; `src/lib/database.types.ts` already has `projects` (slug, mode, brand_id, used by the dashboard shell) and `share_sessions.project_id` is `not null` pointing at `cloud_projects`.
- **Move:** grep `database.types.ts` and `supabase/migrations` for every name a spec introduces before writing the migration. The team projects live in `team_projects` and `project_presence`; share sessions link through `share_sessions.team_project_id`.

## Search Console says "indexing falls" and the sitemap is clean

- **Signal:** every URL of the landing sitemap is 200, self-canonical and indexable, yet pages go "Discovered, currently not indexed" and "Page with redirect". The cause was elsewhere: the docs sidebar linked three pages that a stale `vercel.json` redirect rule sent to another page, `feega.app` (no www) answered 200 with the same pages, and IndexNow was submitting under a host no sitemap URL carries.
- **Move:** audit the live site per host (sitemap, robots, status without following redirects, canonical, robots meta, internal links), not only the sitemap. A redirect rule must never match a page that exists (`web-docs/test/redirects.test.mjs`), and every link of the built site must resolve (`landing/src/lib/site/built-links.test.ts`, `web-docs/test/links.test.mjs`).

## Un testo che descrive il codice senza un test che lo legga invecchia in silenzio

### Le pagine framework della landing dicevano "quattro item con comportamento" e il codice ne aveva sette
Segnale: la copy di `/templates/react` nomina `useState` e `useId`, che nessun item usa, e conta
quattro item con script quando sono sette. Nessun test la leggeva, quindi ha retto mesi. Mossa:
una tabella accanto alla copy (`BEHAVIOUR_IDS`) e un test che la confronta con i sorgenti di ogni
framework (`framework-hubs.test.ts`); la copy cita il numero e un test vieta i falsi noti.

## A phone tab dies without a log: the page that crashed cannot report itself

- **Signal:** a heavy repo (`traidue.com`, 87 MB of files, 70 MB of them images) opens on an iPhone, the editor shows, then Safari reloads the tab. No `cloud boot failure` line, and emulated iPhone in Playwright passes because it has no memory cap.
- **Move:** a boot leaves a trail in `sessionStorage` at every stage (`crash-trail.ts`); the next load that finds it stale reports `outcome: crashed` with the last stage and shows the memory screen instead of retrying the same path. Measure with `MEMORY=1 node scripts/cloud-matrix.mjs <repo> chromium` (process RSS, page heap, IndexedDB puts); `textByPath` over binaries and `vm.snapshot` of `node_modules` right after `ready` were the two page-side costs.

## A Platform field the session reads is silently dropped when `nodePlatform` does not list it

- **Signal:** a new `Platform` port works in the VS Code host and in unit tests, but the `npx feega` editor shows nothing (no team section): `nodePlatform` builds the object field by field, so a port passed by `cli.ts` and not named in `NodeHost` never arrives.
- **Move:** add the port to `NodeHost` and to the returned object, with a `node-platform.test.ts` case that reads it back, and look at the real `npx feega` editor signed in before calling it wired.

## A worktree that symlinks the main repo's `node_modules` tests the main repo's packages

- **Signal:** a new export of `packages/live-edit` is `undefined` in a webview test of the worktree, though the file is there: `node_modules/@feega/*` are relative symlinks, so a symlinked `node_modules` resolves them to the main checkout.
- **Move:** make `node_modules` a real directory in the worktree, symlink each entry of the main one except `@feega`, and recreate `@feega/*` with the same relative links so they point inside the worktree.

## A new `/app/...` page redirects to `/app` until it is in `REACHABLE_PATHS`

- **Signal:** a new settings section has its route, API and tests green, but opening the URL signed in lands on the projects dashboard.
- **Move:** add the path to `src/lib/app-routes.ts` and its test; open the page signed in before calling it wired.

## A remote image in the editor webview is blocked by its `img-src` until the host is listed

- **Signal:** a picture URL arrives in the right data (relay presence, tests green) but the editor draws initials: `panel-html.ts` allows only `cspSource data:` for images, and the browser drops the request without an error in the UI.
- **Move:** list the host in `AVATAR_HOSTS` in `inspect/src/host/panel-html.ts` with its policy test, and open the editor with a real remote picture before calling it wired.

## `schema-drift-check` blames `orgs_members.first_name` when a profiles column is not applied yet

- **Signal:** "columns the code names that no migration adds" for a table that only appears as an embed, e.g. `orgs_members.first_name` from `profiles!inner(first_name)`, next to the real "migration not applied" for `profiles`.
- **Move:** apply the migration and rerun: the embed probe passes once the column exists. Do not rename the embed.

### Una tab Cloud non entra nella stanza senza GitHub collegato
Segnale: in locale `/api/cloud/room` risponde 401 `connect GitHub to join this session` anche su un repo pubblico, e `feegaCloud.room` resta vuoto, mentre `/app/p/...` si apre. L'account di test non ha una riga in `github_connections`. Mossa: per provare ciò che passa dalla stanza serve un account con GitHub collegato dall'utente; non si forgia un codice di stanza. Il lato server (entra, invia) e il lato pagina (iframe che risponde a `agent-ask`) si provano separatamente.

## Cloud tab says "kernel worker failed to load" on a hand-started dev server

**Signal:** `/cloud-vm/feega.json` and `/assets/kernel-worker-*.js` answer 404 in the vite log; the boot fails at "booting the VM". Cause: `vite dev` started directly skips `predev`. **Move:** `node npx/build.mjs && node scripts/cloud-vm-assets.mjs`, then restart the server.

## Two browsers on a local relay: the Chrome extension cannot reach localhost and the host needs a signed-in account

- **Signal:** the Chrome tool shows an error page for `localhost:<port>` while `curl` answers 200; the Share popover says "Sign in to Feega" under `npx feega` with `FEEGA_API_KEY` set.
- **Move:** drive Playwright (`@playwright/test`) with one context per person. Run the host with `HOME` pointing at a temp dir holding `.config/feega/session.json` (`refresh_token` and `user.email`), `FEEGA_WEB_URL` at a stub answering `POST /api/v1/sessions`, `FEEGA_RELAY_URL` at your own `wrangler dev` relay. Visitors enter at `http://<sid>.localhost:<relay>/__feega/auth?token=<signed>&next=/`, one cookie per context.

## Local two-browser run of comments: sign in with a magic link, no password

- **Signal:** a second browser must sign in as the test account without a password.
- **Move:** `admin.auth.admin.generateLink` for the test account, then `/auth/confirm?token_hash=...&type=magiclink&next=/s/<sid>` in a fresh Playwright context.

## A client preview's module scripts answer 403: the sandboxed page sends no cookie

- **Signal:** the link opens a blank page, CSS loads, every `type="module"` script and chunk of the built app is a 403 from `/p/<id>/`.
- **Move:** the preview is served with `sandbox` and no `allow-same-origin`, so its origin is opaque and module fetches carry no credentials. The signed token therefore lives in the path, `/p/<id>/<token>/...`, and every document and asset is checked against it. Test the preview in a real browser, not only through `servePreview`.

## `npm install` in the VM removes packages the VM added

- **Signal:** a build after `npm install --no-save <pkg>` dies with `Cannot find module 'napi-wasm' from lightningcss`; the install log says `removed 1 package`.
- **Move:** install build-only tools with `npm install --prefix /tmp/<dir>` and import them by file URL; never touch `/app/node_modules` after the first install.

### Un plugin dell'editor che riscrive il suo stato a ogni evento sporca la cronologia
Segnale: nel test e2e il bottone Undo «non fa niente», il file resta uguale e `canRedo` è falso. Causa: un campo
(es. l'hex di un colore) emette `change` al blur quando si clicca Undo, il plugin riscrive lo stesso valore, e
l'undo annulla quella scrittura vuota. Mossa: il plugin confronta con l'ultimo stato scritto e non propone
niente se non cambia (test: `scrive niente se il controllo riceve il valore che ha già`). E ricostruire
`inspect/dist` (`node inspect/build.mjs`) prima di ogni giro e2e: un dist vecchio fa sembrare vivo un bug già corretto.

## Cloud: `vendor/pnpm-pack.bin` 404 e `svelte-kit sync exited with 1`

Segnale: log con `[rolldown] Downloading @rolldown/binding-wasm32-wasi ... on WebContainer`, poi
`pnpm: not available: vendor/pnpm-pack.bin is not served here`. Non è pnpm del repo: è rolldown (Vite 8)
che, senza il binding wasm, lancia `pnpm i` da sé, e il deploy non serve i vendor di Vivari. Mossa:
prima del sync mettere il binding in `/tmp/rolldown-<versione>` con npm (`seedRolldown`). Un sync
che fallisce mostra le ultime righe di output e non ferma l'apertura se `prepare` lo tollera (`||`).

## A phone tab that dies after `ready` loops with no report: the trail was settled too early

- **Signal:** `traidue.com` on a phone: the editor opens, the app never shows, the page reloads again and again, and no `crashed` report arrives. The trail of `crash-trail.ts` had been wiped 60 s after `ready`, but the dev server and the first load of the app (Vite dependency scan, `three`, `firebase`) run after that.
- **Move:** the trail lives until the dev server answered plus a quiet window (`settleOnceAppRuns`), the stage after `ready` is `running the app`, and a hidden tab clears it (`clearWhenHidden`), because the OS killing a background tab is not a crash of ours. Memory on a real phone is not modelled by Playwright: confirm with Safari Web Inspector.

## Admin stats slow on 15k rows: the cost is the round trips, not the data
Signal: `/app/admin/stats/*` takes 2 to 3 s per load and per range change, while `usage_events` is 4 MB.
Cause: three adapters paged 1000 rows at a time (about 15 requests per section, up to 29 on the overview) and
aggregated in JS, and every range change reran everything, including the blocks that ignore the range.
Move: count requests per load with a `fetch` wrapper before touching anything; aggregate in SQL functions
behind a port with the paged path as fallback; cache per (page, range) and memoize the range-free sources
(tests: `ttl-cache.test.ts`, `page-cache.test.ts`, `fallback.test.ts`, `stats-sql.test.ts`).

## Cloud: un repo che non si apre è quasi sempre una classe, non un caso

Segnale: un repo nuovo muore con una riga che non hai mai visto (`vendor/X is not served here`, `Downloading ...-wasm32-wasi`, `EUNSUPPORTEDPROTOCOL`). Mossa: prima cerca la riga in `FAILURES` (`src/lib/cloud/client/failure-class.ts`) e in `docs/cloud-robustness.md`; se la classe c'è, la difesa è una riga di tabella (`WASM_BINDINGS`, `UNUSABLE_DEPENDENCIES`, `OTHER_LOCKFILES` in `preflight.ts`), non una patch per repo. Il runtime Vivari chiede a runtime solo i path `vendor/` elencati in `vendor-assets.ts`: un tarball nuovo con un path non classificato fa fallire `vendor-assets.test.ts`.

## Il cancello per il testo non protegge il canale binario

Segnale: un visitatore viewer o ospite esegue azioni da host (installa un plugin, lancia l'AI, fa push) pur con
`gate.ts` verde, oppure un frame spazzatura chiude `npx feega` con `SyntaxError`. Causa: `fromVisitor` in
`share/client.ts` passava i frame `WsBinary` all'editor senza `guarded()`, e `editor-server.ts` faceva
`JSON.parse(String(data))` su testo e binario insieme. Il test del cancello provava solo frame di testo. Mossa:
il canale dell'editor parla solo testo, il binario si scarta alla fonte, il parse non lancia mai. Ogni
nuovo ingresso verso un handler d'host si prova con testo, binario e spazzatura (test: `drops every editor
message that a viewer sends as a binary frame`, `survives garbage frames and ignores binary ones`).

## A new `ToView` kind merged onto a branch with a visitor allowlist is visible to nobody's tests until `view-filter.test.ts` runs
Signal: after merging `dev`, `view-filter.test.ts` says the table does not list `agent-file`, and a visitor would have received a host-only reply. Move: every new `ToView` kind gets a row in `VIEW_RULES` (`Show.Nobody` for host-only replies) and a line in the test's `PRIVATE_TO_HOST` or `EDITORS_ONLY`, in the commit that adds the kind.

## One path rule table, read by the server and by the host
Signal: the GitHub path refused `package.json` and the live-session path did not, because each side kept its own table. Move: `packages/share-protocol/src/file-path.ts` holds the table and `guardedPath(value, Access)`; the server, `questionOf` (so the relay and the host) and `contained()` (on the realpath) all call it. A new protected path is one row there.

## Sandbox

### Il ponte Feega non trova `vite` sotto pnpm: un import runtime dentro `node_modules/.feega-inspect`
Segnale: `Cannot find package 'vite' imported from …/node_modules/.feega-inspect/vite.js` su un progetto Astro con pnpm (astro-paper); il messaggio mostrato era «Dependencies aren't installed». Il launcher sta in una cartella che risolve solo i pacchetti di primo livello, e pnpm non rende `vite` di primo livello se non è una dipendenza diretta. Mossa: il bundle del plugin non importa `vite` a runtime (`workspaceRootOf` sostituisce `searchForWorkspaceRoot`), e un test fa il build e cerca `from "vite"`.

### «ready» non diceva se l'app girava, e la sonda della porta non scattava mai
Segnale: 18 repo su 33 «ready» con anteprima vuota. `share live` esce anche senza dev server, e `appProbe` leggeva la porta con `[0-9]*$` mentre l'URL del log finisce con `/`: la porta restava vuota e l'app risultava sempre su. Mossa: lo stage finale è `ready-no-app` se la sonda non dice `up`, e il test apre una porta vera per il caso su e una chiusa per il caso giù.

### Il bootstrap in `sh -c` muore in silenzio sull'immagine Vercel Sandbox
Segnale: la sandbox resta `installing`, `/vercel/app` non esiste, nessun errore. `/bin/sh` è dash e rifiuta `trap … ERR`; con `set -e` lo script esce alla prima riga e il comando detached non lascia traccia. Mossa: lanciare ogni script con `bash -c`, e provarlo in una sandbox vera prima di fidarsi dei test con il provider finto.

### Un repo di prova il cui dev server risponde 500 non avvia la condivisione
Segnale: l'editor risponde in sandbox ma il relay dà 503 "host offline". `share-session` rifiuta di partire se l'app non risponde. Mossa: per l'e2e scegliere un repo che si avvia senza segreti (non uno che richiede un `projectId` Sanity).

## The web app and the relay deploy on their own, so a token change that one side needs breaks visitors after a minute
Signal: after the web app started putting a 60 second ticket in the sign in link, a relay that had not been deployed yet stored that ticket as the cookie and every visitor was cut off a minute later. Move: ship the relay first (it accepts both forms until `LEGACY_CUTOFF_S` in `packages/share-protocol/src/transition.ts`), then set `RELAY_TICKETS=1` on the web app; the host client sends its token in a header and falls back to the URL on a 401, so an extension can be released before or after the relay.

## A policy subquery that says `s.org_id = org_id` compares the session with itself
Signal: an RLS `with check (exists (select 1 from share_sessions s where s.id = session_id and s.org_id = org_id))` lets a member of org A insert a row for org B's session. Inside the subquery a bare `org_id` and `session_id` resolve to `s`, so both conditions are always true. Move: qualify the outer row (`share_comments.org_id`) in every subquery of a policy; `src/lib/server/cloud/share-rls.test.ts` reads the last definition of each share policy and refuses the bare form.

## Dopo un riposo di cinque minuti la condivisione al risveglio a volte fallisce
Segnale: la sandbox si risveglia con lo stesso sid ma il log dell host finisce con `share failed` e lo stato resta `starting`; con uno stop esplicito subito prima il risveglio riesce. Mossa: l host riprova la condivisione (4 tentativi, 5 s) e stampa il motivo; leggere `/vercel/feega.log`.

## A second Playwright context signed in with the same magic link is signed out
Signal: the dialog says "You are signed out" in the second viewport of a screenshot script, with no request sent. Move: `generateLink` once per browser context, the `token_hash` is single use. Also keep scripts and logs in your own subfolder of the scratchpad, other agents overwrite shared names like `shoot.mjs` and `dev.log`.

## `npx feega@0.5.9` is invisible to the process it starts

Signal: a launcher that wants to skip its self-update when the user pinned a version finds nothing
in the environment: npx sets `npm_command=exec` and `npm_lifecycle_script="feega"` whether or not
a version was given, and `npm_config_package` only exists with `-p`. Move: the opt-out is
`FEEGA_NO_UPDATE=1`, documented next to the pin; the table in `npx/src/relaunch.ts` only detects
`-p feega@<version>`.

## Element selection does nothing on a new Astro starter

Signal: `npm create astro@latest` (Astro 7), click selects nothing, Layers shows `html > body`, the served HTML has `data-astro-source-file` but no `data-feega-src`. Astro's own `data-astro-source-file` is stripped by its dev toolbar on every Astro version: it is not the cause and cannot be used. Cause: Astro 7 has no `@astrojs/compiler`, only `@astrojs/compiler-rs`, and the tagger found no compiler and tagged nothing. Move: `ASTRO_PARSERS` in `packages/source-map/src/inject.ts` lists one row per compiler. `hasSourceInfo` also ignored the synthetic `(html)` and `(page)` layers, so the "no source info" notice never showed.

## The editor ready line is a contract

**Signal:** every `npx/test/*.e2e.mjs` fails with `the editor did not start`, and the desktop app or the MCP server never finds the editor. **Move:** the CLI must print `editor ready on <url>`. The desktop app (`cli-process.ts`), the MCP server (`mcp/editors.ts`) and the e2e tests parse it. It is built by `readyLine` in `npx/src/ready-line.ts`, pinned by `ready-line.test.ts`; change the friendly lines around it, never that one.

## A launcher outlives a feega that got SIGKILL

**Signal:** `ps` shows `node .../node_modules/.feega-inspect/launch.mjs <port> 127.0.0.1` with parent pid 1 after an agent killed `npx feega` hard (SIGTERM, then SIGKILL two seconds later); the port stays held and several pile up per session. **Move:** a SIGKILLed parent runs no handler, so `stopSpawned` and `stopGroup` never fire, and the child is `detached` into its own group. The child must watch its parent: `dieWithParent` in `inspect/launcher/die-with-parent.mjs` kills its own group when stdin (the pipe feega keeps open) ends or `process.ppid` changes. Test in `orphan-launcher.test.ts`: a fake parent spawns the watcher plus a worker, the test SIGKILLs the parent and asserts both pids are gone and the port refuses. Next and `--command` servers do not call it yet.
## An edit lands on the wrong line, or is refused, on an attached server or a component library

**Signal:** `card.tsx:32` refused for text typed in a page, or `App.tsx:54` for an `<h1>` on line 19, with `attaching to the dev server already running` in the log. **Cause:** text a component takes as `children` or `{...props}` is written at the call site, not in the component. On a server Feega did not start there is no transform, and React 19 `_debugStack` gives positions in compiled code. **Move:** `callSiteText` resolves children to the page that writes them; `stampSources` marks stack and Vue positions with `data-feega-guess`, and the host refuses edits while the page only has guesses. The refusal wording lives in `UNTRACKED_ELEMENT` (`packages/live-edit/src/refusal.ts`).
## A framework fixture that only uses the happy styling path hides the refusal

**Signal:** a user on a plain Vite + React app gets "className is not a CSS module class, not written" while the `react-css` matrix is green. **Cause:** the fixture styled every element through a CSS module, so the global-class path never ran, and the writer refused a class with no rule or a stylesheet imported only by the entry. **Move:** every styling path a docs page promises has an element in the fixture and a test on the real writer (`css-module.test.ts`).

## A dependency that loads locally can crash on Vercel functions

**Signal:** every route that imports `@vercel/sandbox` answers 500 on Vercel with `ERR_REQUIRE_ESM ... @workflow/serde ... from @vercel/drives/dist/drive.js`, while it works in local dev on any Node and in tests. **Move:** Vercel's function loader refuses `require()` of an ES-only module even on nodejs24.x. Keep `@vercel/sandbox` at 4.0.0 (5.x pulls `@vercel/drives`, pinned by `sdk-version.test.ts`), and prove a new server dependency on a `vercel deploy` preview with `vercel curl` before calling it shipped.

## npm publishes through trusted publishing, not a token

**Signal:** a release's `npm` job fails with 403 "Two-factor authentication or granular access token with bypass 2fa enabled is required", or an OIDC error. **Move:** `feega` and `feega-source-map` trust GitHub Actions on npmjs.com (repo andreabuttarelli/feega, workflows `vscode-release.yml` and `source-map-release.yml`). The publishing job needs `id-token: write` and npm 11.5 or later, and no `NODE_AUTH_TOKEN`. Renaming either workflow file breaks publishing until the trusted publisher on npmjs.com is updated.

### Sandbox: "nav_wiki is not a function" è una rete chiusa, non un bug dell'app
Una app con Paraglide carica i plugin inlang da `cdn.jsdelivr.net` a dev time; la policy di rete deny-by-default li blocca e i messaggi compilano vuoti. Segnale: `X is not a function` su messaggi i18n in un sandbox, e `share failed` nel log. Mossa: leggi `/vercel/feega.log`, poi aggiungi l'host a `Host` in `cloud-sandbox/policy.ts`. Il boot ora scrive `failed:share:<ultima riga feega:>` in `.feega-stage` e lo stato lo espone come `failedStage`/`failedReason`.

### A sandbox share refused with "The app does not answer" while the app was just slow
**Signal:** `failed:share:feega: share failed: The app does not answer` and, a minute later, the app answers 200. A cold dev server (Paraglide, 42 s) misses the 5 s page check. **Move:** the check reads a port that accepts connections as `Warming`, and `Warming` shares; only a port nobody listens on is `Silent`. The row lives in `SHARES_WHEN`.

### A bootstrap that installs on its own diverges from local
**Signal:** `ERR_PNPM_BROKEN_LOCKFILE` in a sandbox for a repo that opens fine with `npx feega`. The bootstrap ran `--frozen-lockfile`; the host installs the way local does. **Move:** the bootstrap never installs the app; the host does, and diagnoses first. Every boot step goes to `/vercel/boot.log`, and a failure stores `failed:<step>:<last line>`. The wait for `share live` ends when the host pid is dead.

### A guest stays on "Relaying" after the host stops sharing
**Signal:** the editor freezes and the websocket reconnect loop logs `302`: the relay answered the upgrade of an ended session with a redirect, which a handshake cannot follow, and the webview retried on every close code. **Move:** the relay refuses the upgrade with `410` and closes visitors with `CloseCode.Closed`; `retryOf` in `packages/share-protocol/src/close.ts` is the one table of codes that stop the retry.

### A share started through MCP gives guests an empty editor
**Signal:** guests see "Waiting for the page to load…" and the host log shows no edits from them. `feega_share` runs in the MCP process while `npx/src/mcp/editors.ts` spawns the editor as a child, so a registry held in a module map is empty in the editor. **Move:** state the editor needs about a visitor travels in the context header; a module map is only an optimisation for the process that holds the share. A cross-process test imports the module twice with `vi.resetModules()`.

### A sandboxed snapshot iframe loses its stylesheets
**Signal:** `/s/<id>/snapshot/styles/0.css` answers 401 while `index.html` loads. `sandbox=""` gives the frame an opaque origin, so its subresources carry no cookies. **Move:** the page mints a ten minute key and the frame loads `/s/<id>/snapshot/k/<key>/index.html`; relative URLs keep the key. The iframe stays sandboxed.

### A sandbox host allowlist breaks apps that call their own APIs
**Signal:** `fetch failed` / 500 in a sandbox for an app that works locally (`sveltejs/realworld`): the dev server calls an external API the allowlist never listed. **Move:** the sandbox policy is `allow: { '*': [] }` with the token transform only on `api.github.com` and `codeload.github.com` and `subnets.deny` for private ranges; exceptions live in the tables of `policy.ts`, never a per-project host list.

### A dead agent was reported as a protocol error and a crash
**Signal:** `ai_session_error` pairs of `agent_protocol` then `agent_crashed` with no hint, mostly `gemini` on Windows. The request rejected with "ACP connection closed" (matches `ACP`) before the exit event, and stderr was ignored. **Move:** `openAcpAgent` keeps the stderr tail, waits for the close to name the exit (`the agent exited (1): <first line>`), and drops non-JSON stdout lines instead of answering them with a parse error. The `Crashed` row sits before `Protocol` in `agent-error.ts`.

### A build's version came from a file the release never stamped
**Signal:** `ext_version` 0.3.0 from `editor=desktop` and Cloud 0.0.0. The desktop release stamped `desktop/package.json` after the bundled CLI was built from `inspect/package.json`. **Move:** `versionToBuild` in `npx/release-version.mjs` takes `--version=` and refuses a tagged build whose version is not the tag.

### A sandbox that opens "slowly" was waiting out a page compile
**Signal:** `share live` 40 s or more after `editor ready`, or `share failed: The app does not answer`, on a heavy Vite or Next app; adding vCPUs changes nothing. The host asked the app for its first page twice (`replyOf` in `dev-server.ts`, `appStateOf` in `page-answers.ts`) with a 5 s wait each. **Move:** both wait 1.5 s and a listening app shares as `Warming`. Measure with a host built from the branch (`node npx/build.mjs`, `npm pack ./npx/dist`): the npm `latest` predates the fix. A page prewarm gains nothing, the host already requests the page.

### Comments said "not signed in" in a Cloud sandbox while the logo menu showed an account
**Signal:** red `not signed in to Feega` and a round-line blob in the Comments tab of a `feega.link` sandbox share. The account in the menu is the visitor's; the sandbox host holds no Feega login by design, so `cloudApi` had no bearer. **Move:** the host sends its share host token (`callerTokenOf` in `npx/src/cloud.ts`) and `openMemberCall` accepts it for its own session. A scoped class named like a global one (`.round` in `AiPanel.svelte`) restyles another panel: name classes by what they are.

### The app, its install scripts and the AI agent could read the sandbox host token
**Signal:** `printenv` in a dependency `postinstall`, the dev server or the agent showed `FEEGA_SHARE_HOST_TOKEN`: `dev-server.ts` and `acp-session.ts` passed `process.env` to every child. **Move:** `HOST_ONLY` in `inspect/src/host/child-env.ts` is the one table of names and prefixes that never reach a child; `childEnvOf` filters at the three spawn sites and `claimHostEnv` deletes them from the host after `hostModeOf` and returns the copy the host keeps. Residual: a same-user child can still read the start-up block through `/proc/<host pid>/environ`; closing it needs the token handed over by file or stdin, not env.

### The GitHub token brokered into a sandbox worked for the whole GitHub API
**Signal:** a network policy rule on `api.github.com` or `codeload.github.com` with `transform` and no `match`: code in the sandbox could read other private repos, open PRs or push through the git data API with the user token (a GitHub App user-to-server token, so every repo of every installation the user reaches). **Move:** `networkPolicyOf` takes a `Brokering` (token, repo, sha) and `BROKERED_PATH` is the one table of what the token may fetch: `GET` of that tarball only, on both hosts. Wake brokers nothing, and its `retarget` overwrites the policy the snapshot restored. Vercel rules run in order and `match` takes `method` and `path` (`exact`, `startsWith`, `regex`), so scope a transform instead of removing it.

### An org viewer opened a sandbox share as an editor
**Signal:** a `viewer` of the org reads terminal Logs or edits code in a `/s/<sid>` sandbox: `roleIn` handed `session.visitor_role` (`editor`) to every org member without a share row, and kept a stored `editor` row as is. **Move:** `SHARE_ROLE_CEILING` in `org-roles.ts` is the one table of the highest share role per org role, and `roleIn` applies it to both paths. A new org role needs a row there, and a missing row reads as `viewer`.

### A token with no audience works until a date in the code, then every sandbox host is refused
**Signal:** `LEGACY_CUTOFF_S` in `packages/share-protocol/src/transition.ts` (2026-12-26): after it `audienceOk` rejects a token with no `aud`, and the relay and the comments API refuse sandbox hosts that connected fine the day before. Nothing fails before the date. **Move:** every signing site names its audience (`hostToken` signs `Audience.Host`), and a test asserts the signed claims. `sandboxHostOf` binds the token to the session org, host user, live status and a route table (`HOST_METHODS`), and `closeRow` closes the share and the relay so a leaked token dies with the sandbox.

### A woken sandbox showed Host offline for hours while the row said running
**Signal:** a stopped project reopens, the page joins its share and the host never answers; `cloud_sandboxes` says `running` with the old `started_at` and the old share, and a newer share sits `live` beside it. The wake probe read the share-live line left in `feega.log` by the previous session, `statusOf` flipped `starting` to `running`, and the wake's own write (`move` from `starting`) then matched no row, so the new share and session were never recorded. **Move:** the wake probe also needs the host pid alive, and the wake records its share with `store.patch` (keeps the state) before it starts the host. Two checks on any "row stuck running" report: `cloud_sandbox_sessions` shows what the provider really billed, and the Supabase api log shows every PATCH on the row.

### "The project is not open" on a screenshot while the sandbox was running
**Signal:** `agent_actions` shows `feega_screenshot` refused with "The project is not open" at the same millisecond for three projects, and the project in use fine seconds before. Claude passed names of other projects (`fixture`, `anomalia-leads`) that have no live `share_sessions` row: `LivePort.ask` returns null for a project with no place, which is the right answer, worded as if it were about the project in use. **Move:** the refusal names the project (`traidue is not open. Call feega_open with project traidue`) so a wrong name is seen. Check `share_sessions` of the named project before suspecting routing.

### A browser in the sandbox base image is invisible to every sandbox already running
**Signal:** `feega_screenshot` with a route answers "No headless browser is installed here" on a sandbox that was fine yesterday. The browser lives in the base snapshot (`scripts/sandbox-base.ts`, `baseSetupScript`) and a project's own snapshot keeps the base it was made from. **Move:** rebuild the base, set the new `SANDBOX_BASE_SNAPSHOT_ID`, and expect old sandboxes to show the message until they are recreated.

## Cloud sandbox

### Gli snapshot si fatturano dopo la fine del test
Segnale: lo storage snapshot Vercel arriva a 30 GB con 3 snapshot necessari; test (parity, sweep) e
vecchie basi restano vivi 30 giorni. Mossa: i sandbox di progetto sono non persistenti (nessuno
snapshot allo stop), il reaper cancella ogni snapshot tranne la base oltre un'ora, e ogni sandbox di
prova si elimina con `deleteOrphanSnapshots`. Lo stato sta in `/app/admin/stats/sandboxes`.

## A Svelte effect that reads a prop object re-runs on every new object

**Signal:** a panel resets its draft, sort or open sheet each time the host re-posts the same view; or the page freezes (an `$effect` that reads and writes the same `$state` through a function that returns a fresh object each time). **Cause:** `result.id` inside `$effect` tracks `result`, and so does anything else the body reads from it, so a refresh with the same id still re-runs the effect. **Move:** read the id through a `$derived` (it only changes when the value does), wrap the body in `untrack`, and make a settling function return its input when nothing changed.
## A board reopens empty, or a new item lands thousands of pixels away

**Signal:** after a restart the board shows no item, or an item sits at x=19490 and Zoom to fit shrinks to 2%. **Cause:** `fitView` with a 0x0 viewport clamps to `CANVAS_MIN_ZOOM`. `{#key boards.tick}` remounts `BoardCanvas`, the `boards.reveal` effect refocuses the last reveal before the shell is measured, and that 0.02 view is saved in `resume.views` and applied on the next open. **Move:** no camera move before the first measure, ignore the reveal seen at mount, and replace a restored view that shows no item with the fit (`showsAny`). The e2e step checks the screenshot, not the board file.

## Inspect harness

### A landing run where no page frame ever hears the bridge

- **Signal:** on `landing/` copies the bridge never answers (no READY, no PAINTED), and the page has no client JS: `@fs/.../node_modules/.feega-inspect/bridge.js` returns 500.
- **Move:** a new module imported by `bridge.js` is missing from `inspect/src/host/bridge-files.json`; add it (`bridge-files.test.ts` names it).

### A device frame that navigated in place reports the old page

- **Signal:** after a page switch the panel jumps back to the previous page, or a frame shows the old page under the new key.
- **Move:** the iframe `src` stays the first page it loaded; read the page it shows from `data-url`, never from `src`.

### An edit that never shows in a page frame

**Signal:** after an edit the device frames keep the element missing or old, while the dev server serves the new code and a plain tab updates. **Cause:** `feega:freeze` pauses CSS animations; an element remounted by HMR with an entrance animation stays at its first keyframe (often `opacity: 0`). **Move:** the page editor never freezes (`Freezing.Never`) and thaws frames on entry; the Flows map thaws a frame when its files change. Reproduce with `inspect/test/page-frames-live.mts`, which adds an entrance animation to the fixture.

### Undo shows in Desktop and not in Tablet or Phone

**Signal:** after a right-bar edit, undo or redo updates Desktop while the other device frames keep the edited value. **Cause:** the style preview reached every frame but `settle` only the active one, so the preview stayed inline in the others. **Move:** a preview message and the message that removes it must have the same reach in `page-bridge.ts`.

### A canvas frame off screen never says it painted

**Signal:** a live frame beside the viewport (the phone in the page view) shows only after `PAINT_FALLBACK_MS`, while the visible ones show at once. **Move:** Chromium throttles `requestAnimationFrame` in off-screen cross-origin iframes, so the bridge's `feega:painted` never fires there. A frame without a trusted picture is revealed on `load`; time page switches with `inspect/test/page-frames-perf.mts`, which marks off-screen frames with `*`.

### Gli shots dell'harness girano con vite-node e un toast copre l'hover
Segnale: `node test/x.mts` fallisce con `TypeScript enum is not supported`, oppure `add-handle` non compare mai dopo una modifica. Cause: gli enum richiedono `npx vite-node test/x.mts` (con `PANEL_PORT` libero e `FEEGA_TELEMETRY=0`); il toast "Saved" sta in basso a sinistra sulla pagina e intercetta il puntatore su quell'elemento. Mossa: passa sopra un elemento in alto, o chiudi il toast; e in Content `Enter` a fine testo apre un nuovo blocco, per salvare e basta usa `Escape`. Le pagine HTML piatte non compaiono tra le route: il sidebar le prende dai link della pagina.

## Two radio groups share a label, so a role-only locator breaks

- **Signal:** e2e fails with `strict mode violation: getByRole('radio', { name: 'Design' }) resolved to 2 elements` after a new mode switch lands.
- **Move:** scope the locator to its `radiogroup` (`Mode` for Design/Navigate, `Editor mode` for Design/CMS).

## Un ramo di revisione che contiene un cambio già pubblicato lo resuscita all'approvazione

**Segnale:** dopo "Undo publish" di un cambio, "Approve" di un altro cambio dello stesso invio rimette il valore annullato; la lista "in attesa" mostra campi già pubblicati.
**Mossa:** il commit del ramo di revisione contiene solo i cambi che aspettano, costruito in un worktree temporaneo dopo aver fuso il ramo di deploy; l'elenco in attesa confronta con `merge-base`, non con la punta del deploy. Test: `non riporta indietro un cambio pubblicato e poi annullato`.

## A user waits on the preview and no event says why

**Signal:** installs with `opened`, `session_end` and no `preview_ready`, `dev_server_failed`, `no_project` or `framework_unsupported`; sessions of 5-300 s. **Cause:** four exits with a screen but no event. (1) `PlanRefusal.ChooseApp` mapped to no `StartCause`, so a monorepo root with several apps run without a terminal (`npx feega` from an agent, a script, the desktop app) showed "Dev server stopped: choose one" and tracked nothing; the "Choose app…" button only prints to the terminal there. (2) The webview waited for the page forever ("Waiting for the page to load…"), (3) showed "no Feega source map" when the bridge never connected (a Node server or static folder), neither reported. `preview_ready` is the bridge connecting, not the dev server answering. **Move:** every stall is a row of `StartCause` (`start-cause.ts`) mapped in `START_FAILURES` (`session.ts`); the webview reports `ToHost.PreviewStalled` after `PREVIEW_STALL_MS` and its text lives in `preview-load.ts`. A new stall is a new `StartCause` plus its message row in `first-run.ts` or `preview-load.ts`. To reproduce with the published package, preload a script that wraps `fetch` for `/api/v1/telemetry` (`node --require ./preload.cjs <pkg>/cli.cjs <dir> --open --no-open`), not `NODE_OPTIONS`: Next 15 breaks on two `--require` entries (`Cannot find module 'a b'`) because Feega appends its own.

## Workspace packages resolve to the checkout node_modules points at

**Signal:** a test imports `@feega/<pkg>/...` and ignores your edit in `packages/<pkg>` in a worktree whose `node_modules` is a symlink to another checkout. **Move:** keep the new code in the layer that uses it (`inspect/src/host/guess-refusal.ts`), or install in the worktree; CI installs its own, so it only bites locally.


## A new workspace package is invisible until it is linked and locked

**Signal:** `Could not resolve "@feega/<new-pkg>/..."` in esbuild or vitest right after creating `packages/<new-pkg>`, in a worktree with a symlinked `node_modules`. **Move:** add the `node_modules/@feega/<new-pkg>` link entry and the `packages/<new-pkg>` entry to `package-lock.json` (so `npm ci` stays in sync) and symlink the package into the shared `node_modules/@feega/` locally; esbuild entries outside `npm ci` can use an `alias` to `packages/<new-pkg>/src`.

## A text edited in a test repo no longer matches the built site

**Signal:** the e2e fails on `h1[data-feega]` or the click-to-field step on a second run, while the first passed.
**Move:** the built site is static and the sandbox repo moved on. Reset the sandbox branch to its baseline commit before each phase (`resetRepo` in `site-extension/test/e2e.mjs`).

## A rebuilt tool still runs the old server code

**Signal:** an e2e fails on behavior you just changed in `src/lib/server`, while the unit tests pass. **Move:** `site-extension/dist-tools/local-target.mjs` bundles the handlers; run `node site-extension/build.mjs` before every e2e.

## Another person's publish leaves your fields on the old text

**Signal:** after a teammate publishes, your next edit of the same field is refused as not publishable. **Move:** a publish keeps the draft row as `published`, and every open panel rebases the field to that text (`publishedBy` in `packages/cms-ui/src/model.ts`).

## A local Supabase from the CLI cannot take the migrations as they are

**Signal:** `db-migrate` stops at `relation "realtime.messages" does not exist`, then at `stripe.subscriptions`. **Move:** start the stack with `realtime` off and its own `project_id` and ports, create the `realtime.messages` and `topic()` stubs as `supabase_admin` and the `stripe` stub tables from `scripts/billing-rls-harness.mjs`, then run `db-migrate`. `scripts/invite-client-e2e.mjs` refuses any non-local database.

## The editor webview breaks on a message kind its handler table lacks

**Signal:** a new `ToView` kind makes every later handler silently stop in the browser, and the dialog waits forever. **Move:** `handlers` in `App.svelte` is a table over every `ToView` kind: add a row for each new kind, even when another component listens.

## The invite dialog waits forever when a host call never answers

**Signal:** "Invite client" stays on "Reading this project" with no error. **Move:** the form renders from local reads at once; the account call runs after it and posts `InviteAccountState`. Every account failure is a `Problem` in `invite-problems.ts` (one rule table: message and action); `invite-api.ts` types 404 on `/site-edit/*` as `NotAvailable` (production lacks those routes until Studio ships). A new host step that awaits the network goes through `within(stepMs, ...)` and a `Problem`.

## Studio on a site inside a monorepo finds texts in the other apps, or none

**Signal:** a text of the site shows as shared with another app of the repo, or as "Not found as plain text" though it is in the code (the repo has more than 800 text files, so the snapshot drops the site's). **Move:** register the site with `root` (`landing`): the snapshot, the routes and the commit only see files under it (`underRoot`, `withinRoot` in `repo-port.ts`). Tests, specs, `e2e`, `scripts` never count as sources. A site that builds its text in code (`lower(HERO)`) stays locked: the rendered text is not the literal.

## A site registered as feega.app is "not registered" at www.feega.app

**Signal:** Studio refuses a site that is registered, or the frame never answers, when the page redirects between the apex and www. **Move:** every address goes through `originOfAddress` and every comparison through `sameSite` (`packages/site-text/src/address.ts`); never `===` two origins. A message to the framed page goes to `alternatesOf(origin)`, since a redirect changes the frame's origin.

## Studio snapshots have no package.json

**Signal:** page metadata works in the editor, but publishing from Studio says "No place to write this on the page". **Cause:** `isTextBearing` skips `package.json`, so a repo snapshot never holds the manifest and dependency based framework detection finds nothing. **Move:** `frameworkAt` only checks dependencies when a manifest is present; otherwise the first rule whose page pattern matches the route wins. Test: `still finds the page when the repo snapshot has no manifest`.

## A new module of the bridge never reaches the page

**Signal:** a bridge command does nothing in the real editor while its unit test passes; `curl <preview>/__feega/<module>.js` answers 200 with the app's HTML. **Cause:** the proxy serves only the files in `inspect/src/host/bridge-files.json`; anything else falls back to the app's index, the module import fails and the whole bridge stays dead. **Move:** list every new `packages/source-map/src/*.js` the bridge imports in that file (`bridge-files.test.ts` checks it), then rebuild `npx` and exercise the command in the editor.

## A collection listed once per language, and every open re-scanning the project

**Signal:** the CMS sidebar shows each collection N times (one per locale folder such as `wiki/en/x`, `wiki/it/x`), and opening an entry takes longer the bigger the project. **Cause:** detection treated each locale folder as its own collection, and every read or write re-listed and re-detected the whole project. **Move:** `mergeLocales` (`packages/md-collections/src/locales.ts`) folds locale-only differences into one collection; the host keeps the scan for 10 s. Tests: `lists each name once with its locales`, `opens entries without detecting the collections again each time`.

## Flows cards stay placeholders on a heavy site

**Signal:** every Flows card shows "/route Desktop · 1440 × 900" and no picture on a large project, while a small fixture renders. **Cause:** pictures came only from `domToPng` on a hidden iframe, two at a time; on a heavy page that takes 10 to 100 s per page (the iframe `load` itself fires in under 150 ms), so the 90 s shot timeout left every card empty. A card also kept the old picture after the value picker moved to another path. **Move:** `CanvasShell` mounts live iframes (12, waves of 4, visible first) even when `snapshots` are given, and `snapFor` hides a picture whose `target` is not the card's current path. Tests: `canvas-shell-live.dom.test.ts`, `snapFor`, `starts the next one as soon as one of the wave finishes`.

## Dynamic Flows cards stay thin strips though their pages are live

**Signal:** `/blog/[slug]`-style cards show "dynamic" and no page while their index pages render. **Cause:** `pageBridge` drops any message whose source is not the main preview frame, so links reported by card pages never reached `linked` and no concrete path was ever found. **Move:** `PagesCanvas` listens for `LINKS` from its own card frames (`cardLinks`) and hands them to `onlinks`. Test: `cardLinks`.

## The preview shows "Not found" on every page: attached to a sibling app's server

**Signal:** popover says "Attached to a server Feega did not start", the port in "already running on" is not the proxy's, every path 404s; another app of the same repo (e.g. `landing/`) has a dev server running. **Cause:** `portsServing`/`servesWorkspace` accepted any listener whose cwd was anywhere under the opened folder, and Vite's `/@fs` proof passes for a parent folder, so the root app attached to the subfolder app's server. **Move:** a listener belongs to an app only if no `package.json` lies between its cwd and the app root (`ownedBy`, `listener.ts`). Tests: `non e il server del workspace se parte da una sottocartella con un package.json proprio`, `con due tab aperte, ognuno vede solo il server della propria app`; end to end: `inspect/test/attach-two-tabs-e2e.mts`.

## Running an inspect e2e script from the shell

**Signal:** `node inspect/test/x-e2e.mts` fails with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` (enum) or `ERR_MODULE_NOT_FOUND` for an extensionless import, and `EADDRINUSE` on `PANEL_PORT` when another agent runs one. **Move:** bundle the script with esbuild (`bundle`, `platform: node`, `format: esm`, externals `@playwright/test`, `vite`, `svelte`, `vscode`), keep the bundle next to the script so `import.meta.url` paths hold, run it with `PANEL_PORT` set to a free port, delete the bundle.

## A fresh worktree cannot build the webview

**Signal:** `node inspect/build.mjs` ends in `Cannot find module './.svelte-kit/tsconfig.json'` and `inspect/dist/webview` is missing, so the harness shots fail. **Move:** run `npx svelte-kit sync` at the repo root, then rebuild. Enums cannot live in a `.svelte` script (`CompileError: TypeScript language features like enums`): put them in a `.ts` file next to the component.

### Su macOS un watcher ricorsivo perde gli eventi nei primi millisecondi
Segnale: un test che crea o cancella un file subito dopo `watch(...)` fallisce in locale su macOS
(FSEvents) e passa su Linux; aggiungere un `console.log` lo fa passare. Mossa: nel test attendere
che il watcher sia armato (`WATCHER_ARMED_MS`) prima di toccare il filesystem.

## Un e2e che nomina un testid di una UI spostata scade a 30 s, e i test dopo cadono a cascata
Segnale: `locator.click: Timeout 30000ms exceeded` su un `getByTestId(...)` in `editing.e2e.mjs`,
seguito da `undo` rossi in serie (lo stato sporco del test caduto resta). La PR che sposta un
controllo (la riga Add è diventata il menu `insert-button`) deve cercare il testid vecchio in
`npx/test/` nello stesso commit: la CI e2e gira solo su `dev` e sulla release. Mossa: `grep -rn
"<testid>" npx/test` prima di togliere un controllo; e dopo un clic che deve selezionare, attendere
lo stato (`waitFor` sulla riga selezionata) invece di `waitForTimeout(800)`, che sulle macchine
lente della CI scade prima della selezione.

## Uno swatch a larghezza 0 nella vera app, intero nell'harness

- **Segnale:** i colori sono vuoti nell'app Electron, il fix passa nell'harness. Non è la CSP: `style-src` ha `'unsafe-inline'` e `getComputedStyle` mostra il `background` applicato, ma `.visual` e il campione sono larghi `0px`.
- **Causa:** `<button>` ha `align-items: flex-start` nel foglio di stile del browser. In una card `flex-direction: column` il figlio con `width:100%` si restringe al contenuto, cioè 0.
- **Mossa:** un contenitore `<button>` che usa flex dichiara `align-items` da sé. Per diagnosticare, leggi `getBoundingClientRect` e `getComputedStyle` dell'app vera con Playwright `_electron`, non solo il background.

## Una pulizia `rm -rf .feega` in un e2e cancella i file che la fixture traccia
Segnale: sveltekit-css rosso su tutti gli OS con `undo restores …` e `ENOENT … .feega/swarm.json`, in
locale verde: `changedFiles()` contiene `.feega/swarm.json` cancellato. `editor.e2e.mjs` gira prima di
`editing.e2e.mjs` sulla stessa fixture e nel `finally` faceva `rmSync(.feega)`, ma la fixture traccia
`.feega/swarm.json`. Mossa: la pulizia ripristina i file tracciati (`git checkout`) e rimuove solo i
non tracciati (`git clean -fdx -- .feega`); per riprodurre, lanciare i due e2e in sequenza sulla
stessa fixture, come la CI. E un'attesa di prontezza su un testo (`getByText('Loading the page')`)
passa a vuoto se il testo cambia (`phase ?? …`): attendere il `data-testid="preview-loading"`.

## Su macOS un dialogo modale arriva dopo il caricamento e si mangia il primo clic
Segnale: solo macOS, "select to source" in `frameworks.e2e` scade a 10 s su più stack mentre
Ubuntu e Windows passano; l'artefatto mostra `elementFromPoint` sullo `.overlay`, nessuna selezione,
e il primo clic della pagina cade su `.scrim` con il testo "Use your browser sign-in?". Causa: sui
runner macOS c'è un browser installato, quindi `SignInDialog` (`dialogKind` = `First`) compare
dopo l'onboarding; sugli altri OS `installed` è vuoto e non compare mai. Mossa: gli e2e chiudono
l'intro con `dismissIntro` (`npx/test/intro.mjs`), che salta anche il dialogo di accesso; e per
capire cosa copre un clic, registrare nel punto del fallimento `elementFromPoint` e il testo del
bersaglio del primo clic (`FEEGA_E2E_ARTIFACTS`), non allungare le attese.

## Le shots di inspect non passano dalla sessione vera

**Segnale:** un'azione del webview funziona nei test della sessione ma negli screenshot non cambia nulla (un `ToHost` nuovo, nessun effetto). **Mossa:** `inspect/test/harness.mts` è un host finto che inoltra a mano solo certi messaggi: ogni `ToHost` nuovo che le shots devono esercitare va aggiunto lì. Le shots lasciano vivo il server sulla porta `PANEL_PORT`: chiudere lo script con `process.exit(0)` e usare un log e una porta propri, perché lo scratchpad è condiviso con altri agenti.

## Un controllo della barra in basso sparisce senza errori

**Segnale:** un'azione nuova nella `SessionBar` non compare negli screenshot a 1440 px: la barra `strip` taglia a destra, senza scroll. **Mossa:** la barra in basso è solo dell'editor e si taglia: sessione e destinazione vivono nel menu in alto a sinistra (`EditDestinationMenu`), visibile da ogni vista; verificare con una shot a 1440 px. Nei test dom i `select` di Svelte 5 reagiscono solo a `change` con `bubbles: true` (eventi delegati).

## dev non compila ma i test sono verdi

**Segnale:** `node npx/build.mjs` fallisce con `Identifier 'x' has already been declared` in `App.svelte`, mentre vitest passa: nessun test monta `App.svelte`, e `svelte-check` filtrato per file non lo mostra. **Mossa:** dopo ogni modifica a `App.svelte` lanciare `node npx/build.mjs` prima del commit, e non fare merge su dev prima che CI `test` sia verde.

## L'editor si blocca all'apertura e l'e2e va in timeout sul primo clic

**Segnale:** `editor.e2e.mjs` va in timeout su `frame.locator('h1').click()` (o lo screenshot non finisce mai) mentre vitest è verde. **Mossa:** un `$effect` che legge e riscrive lo stesso `$state` gira in loop. Dentro un effetto, lo stato che si legge solo per calcolare il nuovo valore va in `untrack` (`track` in `agent-focus.svelte.ts`). Si trova in fretta bisecando i merge `--first-parent` con `node npx/build.mjs` e l'e2e a ogni passo.

## L'e2e passa su macOS e cade su Linux: un drag si ferma dopo il primo movimento

**Segnale:** i test di trascinamento in `editing.e2e.mjs` falliscono solo su ubuntu e windows, la pagina non cambia e non arriva nessun `pointerup`. **Mossa:** riprodurlo in un container Linux (`node:22-bookworm`, `npm ci`, `npx playwright install --with-deps chromium`) e stampare gli eventi su `window` in cattura: un `dragstart` seguito da `pointercancel` è un drag nativo del browser che prende il posto dei pointer event. L'overlay della pagina lo annulla con `ondragstart`.

## Un test di sincronizzazione sul file di sessione fallisce a caso

**Segnale:** i test di `account.test.ts` che scrivono il file di sessione subito dopo `subscribe` falliscono a ogni giro con un test diverso (`expected null to be ...`). **Mossa:** `fs.watch` e `fs.watchFile` prendono la loro istantanea in modo asincrono, quindi una scrittura appena dopo la sottoscrizione si perde. `fileAccountStore.subscribe` ora scatta l'istantanea in modo sincrono e confronta a intervalli. Il test `notifies a change made right after subscribing` lo tiene.

## L'import Figma Sites cade con "Package subpath './cli' is not defined by exports"

**Segnale:** l'import fallisce solo in cartelle sotto un albero con un altro `node_modules/playwright` (es. `~/Documents`) di versione diversa. **Mossa:** l'importer usa solo il proprio runtime in `~/.feega/import-runtime` con versione fissata (`PLAYWRIGHT_VERSION`), mai la cartella di destinazione; Chromium si installa con il `bin` del runtime lanciato da `process.execPath` con `ELECTRON_RUN_AS_NODE=1` (nel desktop `execPath` è Electron). Il test `ignores a playwright installed in the destination folder` lo tiene.

## L'import di Figma Sites salva una sola variante per percorso, e vince l'ultima catturata

**Segnale:** nel sito importato un'immagine è sfocata o non si carica, ma `verify` passa: il CDN serve `/_assets/v11/x.png`, `x.png?w=512` e `x.png?h=821` come file diversi, e il mirror li scrive tutti su `public/_assets/v11/x.png`; l'ultimo catturato (il thumbnail del contesto phone) sovrascriveva l'originale. **Mossa:** `mirror` scrive prima le varianti peggiori (con query, più piccole) e per ultima la migliore. `audit` conta come `broken` anche le immagini con risposta 200 ma non decodificabili, che prima non erano un errore.

## La canvas Flows scatta in pan e zoom e si accusano gli iframe

**Segnale:** su un progetto pesante il pan a 4x CPU sta a 12 fps con decine di long task e `BeginMainFrame` domina la traccia. **Mossa:** gli iframe dello stesso sito (stesso site, origin diversa) girano nel thread principale del pannello, quindi la traccia li confonde con l'app. Misurare prima di nasconderli: con `display:none` su tutti gli iframe l'fps non cambiava; il costo era `arrowsOf` ricalcolato a ogni passo di zoom perché prendeva `scale` solo per la testa delle frecce. Ora la geometria si calcola una volta e la testa si disegna con `headPath(arrow, scale)`. Il profilo si prende con `PROFILE=1` in `inspect/test/flows-perf.mts`, headed (`HEADED=1`), mai headless.

## Un iframe rimesso con `display:none` lampeggia di bianco

**Segnale:** nel probe `flows-perf.mts` una sola cornice bianca (media 255) tra la snapshot e la pagina live, nessuna con la sola `visibility:hidden`. **Mossa:** `display:none` scarta le tile dell'iframe, e il segnale `PAINTED` (due rAF nella pagina) arriva prima che il compositor le abbia ridisegnate. Per fermare un iframe si usa `visibility:hidden`, non `display:none`.

## La canvas Pages mostra una pagina spostata a sinistra, colonna stretta, banda vuota a destra

**Segnale:** la figura di una cornice è sfasata ma la pagina live e uno screenshot Chromium alla stessa larghezza sono giusti, e la cattura odierna (`captureFull` in un iframe 768 o 390 o 1440) riproduce pixel per pixel la pagina. **Mossa:** è una figura vecchia, presa con il codice di cattura prima di #3624 (margini `auto` congelati a 0) e riletta dalla cache su disco. La cache ora si invalida con l'hash di `capture.js`, `capture-lib.js`, `freeze.js` del bridge servito, con il file sorgente più recente del progetto e con la misura del frame; ogni modifica di un file non-pagina ritaglia tutte le pagine. Prima di toccare la cattura, ricatturare con la versione vecchia di `capture.js` (`git show <sha>:packages/source-map/src/capture.js`) e confrontare.

## Una decisione in attesa non sparisce mai dalla lista (Svelte `$state` e identita)

**Segnale:** nel deck di review il pulsante "Undo" resta per sempre e la carta non torna. **Causa:** `decisions` era `$state([])`: gli oggetti messi dentro diventano proxy, quindi `filter((d) => d !== decision)` non trova mai l'originale. **Mossa:** liste di oggetti confrontati per identita sono `$state.raw`, riassegnate e mai mutate. Gli e2e dell'inspect con fixture SvelteKit senza `@sveltejs/adapter-auto` installato: riscrivi `svelte.config.js` della copia in `export default { kit: {} }` e lancia con `PROBE=1` (senza, l'avvio e piu instabile).

## Flows on a real app

- Signal: a menu click records 0 steps. Move: Radix modal menus retarget the click to html; read the pointerdown target.
- Signal: a step picture shows the page before a navigation. Move: wait for the URL to change before the quiet window.
- Signal: replay pictures are all the login page. Move: replay signs in with the test account, then runs again.
- Signal: replay clicks the wrong repeated element. Move: keep its index among elements with the same source.
- Signal: dev proxy crashes with ERR_HTTP_HEADERS_SENT. Move: destroy the reply when the upstream errors after headers.
- Signal: replay of a menu click does nothing. Move: press pointerdown, mousedown, pointerup, mouseup before click; Radix opens on pointerdown.
- Signal: replayed click hits a layout container. Move: record the control name and find the named control inside the source element.
- Signal: login replay fails with masked fields. Move: type the test account email and password where the recording masked them.

## Agent chat

- Signal: a message to an agent chat gets no reply and a new chat appears in the list. Move: a send to an existing chat answers in that chat; only a send with no chat may start a worktree run. The harness skips `sentFromPanel`, so cover it in `session-agent-runs.test.ts`.
- Signal: isolating agents by sending each message to a new chat in a new worktree makes replies vanish. Move: a chat keeps its id when it gets a worktree: bind the worktree to the existing chat (`isolate` in `ai-chat.ts`), reopen the agent session in it, never create a second chat.
- Signal: an agent error says "exited with code null". Move: null means a signal killed it; the message now names the signal. A kill with no signal named is an external one, not an in-app close.

## Native addons

- Signal: a prebuilt `.node` fails with "code signature invalid" inside a hardened Electron binary. Move: run it in a host with `disable-library-validation` (the VS Code `Code Helper (Plugin)` has it, the main `Code` binary does not); the Feega desktop signed build needs `build/entitlements.mac.plist`. Test with `ELECTRON_RUN_AS_NODE=1` on the helper.
- Signal: `@fugood/whisper.node` loads but `initWhisper` says "fallback to local build". Move: the platform package failed to dlopen and the error was swallowed; require `@fugood/node-whisper-<platform>-<arch>` directly to see why.

## Agents never start on their own in the page editor

**Signal:** project shows "N to fix" but no agent runs and Swipe stays empty. **Move:** the proactive run waits for a complete report (every page checked); the page editor only probed the focused page, so it never completed. Probe `rowsIn` always (`page-checks.dom.test.ts`); onboarding `Pending` also holds runs on purpose.

## Selection on the canvas device frames

- Signal: selecting gets slow on a page with many issue badges, and a CPU profile shows `follow` → `observeSizes` → `querySelectorAll` in `track.js` as the top cost. Move: the three device frames share the panel's main thread, and every followed slot used to re-query every other slot on each follow and each DOM mutation (N² lookups per sync). Element lookups belong only in the per-frame `measure`. Measure click to outline and to right bar with `inspect/test/select-perf.mts` (`APP_ROOT`, `PROFILE=1`, `COUNT=1` for bridge messages per frame).
- Signal: a CPU profile of the page editor is dominated by the app's own animation loops, three times over. Move: frames that are neither active nor hovered rest (`feega:rest`): the bridge holds the page's `requestAnimationFrame` callbacks and the bridge itself uses `nextFrame(win)`. Never pause CSS animations to save work: an element HMR remounts stays at its first keyframe.

### Follow lento: il worktree riparte da zero a ogni clic
Segnale: clic su Follow, nessun feedback e 10-60 s prima della vista del worktree. Cause: il worktree non ha
`node_modules` (ignorata da git), quindi ogni Follow lancia install e un vite freddo, e `useTree` aspetta il dev
server prima di rispondere. Mossa: `git-worktrees` collega `node_modules` del progetto nel worktree (solo se git
la ignora, `check-ignore`), la sessione avvia il dev server del worktree appena il run parte (`agent-runs/warm.ts`)
e parcheggia quello principale invece di fermarlo, così Follow e Back lo riprendono già acceso. La misura vera sta in
`inspect/test/follow-real-timing.mts` (sessione reale); l'harness con `useRoot` finto non vede nulla.

## Impostazioni di progetto cancellate da Discard all

- Segnale: dopo "Discard all" spariscono `.feega/agents`, `.feega/swarm.json`, `.feega/flows`. Causa: i file `.feega/**` creati da un agente o da Feega entrano nella sessione come file nuovi, e il discard (`discardPlan`) e l'undo (`replay`) rimuovono i file nuovi; essendo untracked, git non ne ha copia. Mossa: `isSettings` esclude `.feega/**` da discard e undo in `file-edits.ts`, e `settingsGuard` salva una copia in `.git/feega-backup/` e in `~/.feega/backups/<progetto>/` prima di ogni azione distruttiva (discard, revert, cambio branch, rimozione worktree, apply) e a ogni modifica, con debounce. Test: `file-edits-settings.test.ts`, `session-settings.test.ts`.
- Segnale: file in `.feega` troncato dopo un crash. Mossa: le scritture passano da `writeAtomic` (temp + rename), mai da `writeFile` diretto.
- Un recupero dopo il fatto non esiste per i file untracked: `git fsck` non trova nulla. La copia va fatta prima, e `.feega/` va committata.

### Il cambio branch aspetta la scansione delle rotte, non il git
Segnale: dopo il cambio branch il velo "Switching…" resta 10-30 s su un progetto con molte rotte, mentre git ha finito in
meno di un secondo. Causa: `showApp` elencava tutte le rotte (`listRoutes`, legge ogni file) prima di postare l'app, per
decidere una rotta di partenza che serve solo se `/` risponde 404. Mossa: `startRouteOf` riceve l'elenco come funzione e lo
chiama solo a `/` mancante. Misura nell'app vera con Playwright `_electron` sul desktop buildato (`desktop/dist/main.cjs`, `--user-data-dir`, `settings.json` con `openDirs`),
non con l'harness. Resta: il primo Follow aspetta ~25 s la prima compilazione di vite nel worktree, perché `node_modules`
condiviso porta con sé la stessa `.vite` e ogni radice la riottimizza.

### Il worktree condivide la cache di vite con il progetto
Segnale: il primo Follow aspetta ~25 s, il log dice "Re-optimizing dependencies because vite config has changed". Causa: `node_modules` linkato per intero porta con sé `node_modules/.vite`; l'hash della config include la radice, quindi progetto e worktree si invalidano a vicenda. Mossa: `linkDependencies` crea un `node_modules` vero con un link per voce, tranne `.vite` (`OWN_CACHES`). Una riga in più in quella tabella per ogni altra cache da non condividere. Anche: `release` del warm toglie la voce da `held` subito, altrimenti un run che torna in lista durante lo stop perdeva il server nuovo. E `.feega/**` non conta come modifica per il cambio branch (`FEEGA_OWN` in `git-branches.ts`). Misura su `landing/` (piccolo): riottimizzazioni nel worktree 1 -> 0; il guadagno in secondi si vede solo su progetti con molte dipendenze client.

### Il replay dei flow sul sito vero
Segnale: flow rotti con "Element not found" o fermi sullo stesso passo. Cause trovate su `landing/`: (1) un passo `open`/`click` con url diverso dalla pagina corrente non navigava mai (`replayFlow` riapre `step.url`); (2) il nome accessibile esatto non basta (`byContained`, parola intera a sinistra); (3) un'etichetta punta al suo campo (`targetOf`); (4) l'idratazione di Svelte azzera il valore scritto troppo presto (`keepTyped` riscrive finché è stabile); (5) una navigazione lato client non manda `feega:source-map:ready` ma solo `feega:location` (`isArrivalMessage`); (6) il recorder tronca le etichette con `…` (`nameOf` lo toglie). Un link a un altro sito non si fotografa: `Fault.External` lo dice. Mossa: l'harness `inspect/test/flows-landing-replay.mts` copia `landing/` in `<worktree>/landing-run` (stessa profondità, altrimenti gli import `../../../../../packages` danno 500) e aspetta che `pictureFiller` finisca prima di leggere i risultati.

### Follow aspetta la scansione del design, non il worktree
Segnale: nell'app desktop il velo "Switching…" resta 6-15 s dopo che il frame del worktree è già visibile, su un progetto grande (radice di questo repo); l'harness con sessione reale non lo vede perché `designRead` è falso. Causa: `useTree` attendeva `showDesign` (una scansione completa del progetto più quattro scansioni di drift) prima di postare `AgentEntered`. Mossa: `useTree` non attende più `showDesign`; il test `shows the worktree before the design scan of the new tree is done` usa 4000 sorgenti perché la scansione sia sempre più lenta del resto. Misura nell'app vera (`desktop/dist`, Playwright `_electron`, `userData` con `settings.json`: `openDirs`, `skipped`): le run proattive partono quando l'onboarding è Seen (report assestato, `fixesHeld` falso), che coincide con la comparsa del pannello profilo: "skip" non le avvia (il clic va a `profile.skip`, che non tocca gli agenti) ma la misura va presa con le run proattive già finite o con `openDirs` e onboarding impostati; un Follow subito dopo un Back sente ancora la scansione in corso (2 s con 25 s di pausa, 5-8 s senza).

### playwright-core impacchettato cerca package.json e browsers.json accanto al bundle
Segnale: `Cannot find module '.../dist/package.json'` al primo require del bundle. Il pacchetto calcola la
radice come `__dirname/..`. Mossa: il bundle sta in `launcher/playwright/lib/shot.cjs`, con `package.json` e
`browsers.json` copiati in `launcher/playwright/` da `build.mjs`. Il binario di Electron non e un Chromium per
Playwright: `executablePath` verso Electron si blocca, niente fallback.

### Un cambio di albero legge il progetto una volta sola
Segnale: dopo ogni Follow, Back o cambio di branch la scansione del design resta occupata 6-12 s e un Follow subito dopo un Back la sente ancora. Causa: `showDesign` lanciava `designScan` più quattro scansioni di drift, ciascuna con la propria `projectSources` (5 letture dell'intero progetto), e una scansione di un albero già lasciato continuava a girare. Mossa: `designPass` legge i sorgenti una volta e calcola design e drift insieme; `showDesign` annulla il passaggio precedente con un `AbortController` e scarta quello obsoleto. I test `reads the project once for the whole design view of a new tree` e `drops the design view of a tree that was left before it finished` (4000 sorgenti) lo tengono. Misura con 4000 sorgenti da 60 righe: Follow 3,6 s a 2,9 s, Back 3,4 s a 2,7 s, Follow-Back-Follow a raffica 8,5 s a 3,2 s, letture da 5 a 1 per passaggio.

### `openPanel` resta appeso in un worktree nuovo
Segnale: lo script dell'harness non stampa nulla per 240 s (attesa di `pages-canvas`) e poi cade; il server sulla `PANEL_PORT` risponde 200. Causa: `inspect/dist/webview` manca perché `node build.mjs` è fallito (nessun `.svelte-kit/tsconfig.json`), e il codice d'uscita di `npm run build | tail` nasconde l'errore. Non è una regressione di dev. Mossa: nel worktree `npx svelte-kit sync`, poi `node inspect/build.mjs`, controlla che `inspect/dist/webview/panel.js` esista; `node_modules` va collegato alla radice del worktree (`ln -s ../../../node_modules node_modules`).

### Il service worker non può sostituire una richiesta che dipende dai cookie
Segnale: un trasporto p2p che serve anche documenti e `fetch` rompe il login dell'app condivisa. Causa: una risposta fabbricata da un service worker non può impostare cookie, e il worker non può allegare i cookie `HttpOnly` a una richiesta. Mossa: il worker prende solo `GET` statici (`script`, `style`, `image`, `font`, media); documenti, fetch, XHR, form e socket restano sul relay. `routable` in `packages/share-visitor/src/worker.ts` è la tabella, con il suo test.

### Il budget di un tentativo WebRTC parte dalla risposta, non dall'offerta
Segnale: nell'e2e con uno STUN irraggiungibile il visitatore segnalava `fallback` anche se ICE sarebbe riuscito. Causa: la raccolta dei candidati (visitatore 1,5 s, host 3 s) consumava i 4 s. Mossa: il budget dei 4 s parte quando la risposta è applicata; la firma ha un suo limite. Il test `offers what it has gathered when candidate gathering drags on` e l'e2e `relay/e2e/p2p.e2e.test.ts` lo tengono.

### Due agenti numerano lo stesso ADR
Segnale: `docs/adr/0002-*` esiste due volte dopo due merge paralleli. Mossa: prima di numerare un ADR, `git fetch` e `ls docs/adr` su `origin/dev`; se c'è già, rinomina con `git mv` nello stesso PR.

### `extraResources` di electron-builder scarta ogni cartella `node_modules`
Segnale: nell'app impacchettata una risorsa extra manca delle sue dipendenze native, anche con `filter: ["**/*"]`; `Resources/npx` ha il CLI ma non `node_modules`. Mossa: non copiarla come risorsa; scrivila in `afterPack` dentro `getResourcesDir(appOutDir)` (`desktop/scripts/after-pack.cjs`). Prima di firmare, perché il binario nativo entra nella firma.

### Un VSIX per piattaforma: il binario nativo va in `dist/node_modules`, non nella root
Segnale: l'addon nativo va dentro un VSIX per piattaforma e `.vscodeignore` ha `node_modules/**`. Mossa: `scripts/package-vsix.mjs` mette l'addon in `inspect/dist/node_modules`, che il bundle `dist/extension.cjs` risolve da solo e che `.vscodeignore` non tocca, poi lo rimuove dopo ogni target. Un VSIX universale senza addon resta pubblicato per le piattaforme senza binario.

## Workspace con più progetti

### Una cache chiave per `change.id` mostra la modifica di un altro progetto
Segnale: dopo aver cambiato progetto, Changes mostra il diff dell'altro progetto, o le miniature prima/dopo sono sbagliate; ogni progetto numera le sue modifiche da 1. Mossa: tutto ciò che è indicizzato per id (`reviews`, `blasts`, `texts`, autori, shot) vive in un `ledger` per root, non in una `Map` della sessione. Lo stesso vale per lo stato del webview che accumula ciò che vede (`seen`, `linked`): per progetto, o una pagina di un progetto compare nell'elenco dell'altro. Un `const` che cattura `root` al momento della creazione (`contained(root, ...)`, `captureRegistry(join(root, ...))`) resta sul primo progetto: passare `() => root`.

### Un risultato lento di un progetto lasciato atterra in quello nuovo
Segnale: dopo il cambio progetto l'elenco Pages mostra le route del progetto di prima (la scansione ci mette ~25 s e il cambio avviene prima). Mossa: ogni risultato asincrono per progetto confronta la `root` (o l'epoca del `routeRuntime`, azzerata da `rebind`) prima di pubblicare; se è cambiata lo scarta e, per l'elenco, lo rifà sulla root attuale. Non confrontare `appRootNow()`: cambia da solo quando parte il server.

### Un file importato dal bridge e non in `bridge-files.json` rompe l'editing senza errori
Segnale: nel preview Layers resta vuoto, il doppio clic non rende il testo editabile, `pageerror: Failed to fetch dynamically imported module`, e in rete `500` su `.feega-inspect/replay.js`. Mossa: `bridge-files.test.ts` lo prende (ogni `./x.js` importato va nella lista); lanciarlo prima di dare la colpa all'ambiente. Il test e2e dei workspace stampa le richieste fallite (`NET`).

### Undo e redo sono uno solo, ma lo stack è per progetto
Segnale: `Cmd+Z` dopo un cambio progetto non fa niente o scrive nel progetto sbagliato (lo snapshot salvato era dell'altro). Mossa: una `fileEdits` per root, scelta da `nextOf` (undo: l'ultima modifica per `time`; redo: la più vecchia tra quelle annullate); lo snapshot porta la `root` e si ripristina solo nella sua.

### Un campo nuovo della risposta del replay sparisce prima di arrivare al flusso
Segnale: il test del replay passa con un driver finto, ma nel pannello il campo (`toggle`, `scrollY`) non c'è mai. Mossa: la risposta della pagina passa da `replayOnFrame` in `canvas-shot.ts`, che ricopia solo i campi che conosce; aggiungi il campo lì con un test, e ogni modulo nuovo di `packages/source-map` va anche in `inspect/src/host/bridge-files.json` (`bridge-files.test.ts` lo controlla).

## Agenti che sopravvivono all'editor

### Due `connect` sulla stessa chat duplicano il transcript
Segnale: alla riapertura il testo dell'agente compare due volte e la chat mostra "the agent supervisor
stopped". Il supervisor serve un solo host: il secondo `attach` espelle il primo, e il primo ha già
riprodotto il log. Causa: `list()` scalda la chat (`warm`) mentre `reattach` aspetta il ripristino dei
worktree. Mossa: `reattach` marca `opening` sulle chat con un run vivo prima di ogni `await`, così
`warm` e `send` aspettano; il test `replays the run once even when the panel asks to list chats` lo tiene.


## Every click in `/app` waits on the layout gate again
**Signal:** a click between dashboard pages fetches `/app/__data.json?x-sveltekit-invalidated=01x` and the page waits one Supabase round trip per sequential `await` in `src/routes/app/+layout.server.ts`. **Cause:** a server layout load that reads `url.pathname` reruns on every navigation, and the client universal loads start only after it answers. **Move:** read `url` inside `untrack`, run the independent gate reads in one `Promise.all`, and warm the client API calls at module load so they overlap the gate. Measure with a prod build and Playwright (`vite build` + `vite preview`), not `vite dev`. A path that is unreachable is refused on hard load only.

## The Stripe Sync Engine tables are invisible to the app roles
**Signal:** `permission denied for schema stripe`, or PostgREST `PGRST106`, on a read of `stripe.subscriptions`. **Cause:** the `stripe` schema grants nothing to `anon`, `authenticated` or `service_role`, and is not exposed to PostgREST. **Move:** read it through a `public` view owned by `postgres` (`billing_subscriptions`, filtered by `auth_org_ids()`), never by granting the schema. The mirror lags Stripe: check `_last_synced_at` before trusting a row, and keep Stripe calls only for the invoice preview and for changes.


## Talk always ends "Could not read your words"
**Signal:** every Talk on a Mac ends Unheard, `.catch(() => null)` hides the error, the recording is intact. **Cause:** the live partial pass and the final pass converted the same `audio.caf` to the same `audio.wav`/`audio.json`; the one that finished first deleted the other's copy and whisper-cli failed. **Move:** every read gets its own temp names, and a transcription error is shown, never swallowed; `a partial read and the final one on the same recording` holds it.

## The panel harness shows no pages for a Next app
**Signal:** `page-row` never appears in `inspect/test` harness runs on a Next fixture, while SvelteKit works. **Cause:** the harness sends `ToView.App` without `project`, the webview treats it as a project switch and clears the routes it just received; SvelteKit gets them again from the runtime scan, Next does not. **Move:** send `ToHost.Routes` once after the panel opens (`page-switch-measure.mts`). Run harness scripts on your own `PANEL_PORT`: another agent holding 5999 serves you its panel.

## Old text ghosts behind a live frame on a page with no background
**Signal:** after a text edit the page frame shows old and new text overlaid, the phone frame shows duplicate lines; the frame DOM holds a single `main`. **Cause:** the canvas keeps the picture under the live iframe, the iframe is transparent, and a page that paints no background lets the stale picture show through. **Move:** a shown live iframe gets an opaque backing (`PAGE_BACKING`), like a browser tab; `la pagina live copre la figura anche se non ha uno sfondo suo` holds it. Reproduce with `inspect/test/i18n-wrapper-shots.mts` (run with `vite-node`, own `PANEL_PORT`, after `npm run build` in `inspect/`).

## A test row without `revoked_at: null` reads as revoked
**Signal:** a route test answers 410 `host_revoked` for a host nobody revoked. **Cause:** `admit` tests `revoked_at !== null`, the real column is null, and a seeded `fakeDb` row that leaves the field out holds `undefined`. **Move:** seed `revoked_at: null` (and `paired_at` when the test pairs); code that creates a host sets the nulls explicitly, as `startPairing` does.

## The relay e2e needs its own install and its own cwd
**Signal:** `Could not resolve vitest.e2e.config.ts` from the repo root, or `wrangler` not found. **Move:** `npm ci --prefix relay`, then `npm run test:e2e --prefix relay -- e2e/<file>`. The relay config aliases only `$lib`, so a test that imports server code mocks `$env/dynamic/private` with `vi.mock`.

## `inspect` tests will not start in a fresh worktree
**Signal:** `vitest` fails on `@vivari/core/dist/assets` or `./.svelte-kit/tsconfig.json`, or `Unknown file extension ".svelte"` for `@lucide/svelte`. **Cause:** the root `vite.config.ts` needs a built `@vivari/core` and the root `tsconfig.json` extends a generated file. **Move:** `npm ci`, then `npx svelte-kit sync`, and run from `inspect/` with an untracked config that only sets `include` (`src/**/*.test.ts`), and for DOM tests the `svelte()` plugin, `environment: 'jsdom'` and `server.deps.inline: [/@lucide/]`.


## Root `npm ci` fails on the lock, or half-installs on a full disk
**Signal:** `npm ci` exits with `Missing: @feega/host-client@0.0.0 from lock file`, or `npm install` prints `TAR_ENTRY_ERROR ENOSPC` and `node_modules/@vivari/core/dist` is missing. **Move:** for the first, `npm install --ignore-scripts --no-package-lock` (the lock stays untouched). For the second, `df -h /System/Volumes/Data`, `npm cache clean --force`, `rm -rf node_modules`, install again; a partial tree never repairs itself.

## Play mode stutters on a page that mutates all the time
**Signal:** play mode scrolls at 4 fps at 4x CPU while the same page in plain Chromium holds 30 to 60, and a trace shows `TimerFire` of 160 ms from `bridge.js` plus hundreds of `feega:tree:result` messages of ~440 KB. **Move:** the layers tree was rebuilt every 150 ms on an animated page and posted to the panel, from frames at rest too. Rest frames (`feega:rest`) hold the animation loop, the tree and the link scan, and the tree wait grows with its build time. Reproduce with `inspect/test/landing-perf.mts` (`ONLY=play,canvas`, `THROTTLES=1,4`, set `PANEL_PORT` when other agents run the harness) and `landing-play-frames.mts` for the frame strip.

## The webview bundle pulls in a node module through a shared file
**Signal:** `node build.mjs` in `inspect/` fails with `"mkdir" is not exported by "__vite-browser-external"`. **Cause:** a webview file imports an enum from a host file that also imports `node:fs`, and the bundler follows the whole file. **Move:** put the enum in a node-free file and re-export it from the host one. `bundle-node-free.test.ts` walks relative, `@feega/*` and dynamic imports and flags bare builtins (`fs/promises`) as well as `node:` ones. In a worktree, `npm ci` fails on dev when the lock is out of sync: use `npm install --no-package-lock --ignore-scripts`, then `npx svelte-kit sync`.

## A session-ai test lists extra "agent" changes about one run in three
**Signal:** `lists a file created straight on disk` gets 3 changes instead of 1, the extras summarised "agent → OpenCode". **Cause:** the turn watch counts every file that changes while the agent works, and listing the agents made the editor write `.feega/agents/*.md` and `.team` into the project at that moment. **Move:** a read that the view repeats never writes; the team is written only on a save or a remove. `session-ai.test.ts` holds it.

## A multi-second stall in play mode at 4x that the main thread cannot explain
**Signal:** `landing-perf.mts` play at x4 shows a 2 to 10 s gap with the main-thread profile 85 to 98% `(program)`, and the trace's heaviest tasks are `RasterTask` / `DisplayItemList::Raster` (1 to 2 s each). **Cause:** headless Chromium rasterises in software, and CPU throttling only slows the main thread. The page's own `city-cycle.ts` animation and blend-mode frames make the raster tasks long, and a tile that is not ready paints blank. **Move:** read the trace's `heavy` list before blaming JS; snapshot encoding (`toDataURL`, `a.onload` in `flow-image`) was a real second source, now held while a card plays (`snapQueue.rest`). Run the bench between sessions of the same size: node counts at x1 went 48k, 65k, 87k across runs while a gate-probe frame and captures were still alive, and stayed at 48k to 51k once the probe frame is blanked.

## The canvas frames and the editor share one renderer, and the panel's fps hides it
**Signal:** `landing-perf.mts` canvas pan holds 60 fps p50 in the panel while 27 long tasks (1.8 s) pile up at x4 and one renderer process holds 2.2 GB and all the CPU; the heaviest tasks are `TimerFire` from `bridge.js`. **Cause:** the panel and its same-site frames run in one renderer, the hovered frame was never at rest, and rest held only `requestAnimationFrame`. **Move:** read the long tasks and the per-process CPU (`cpu`, `cpuTotalS`, `rssTotalMb` in the results), not just the panel fps. A frame rests while the canvas moves and pauses its animations. `PANEL_HOST=localhost` serves the panel from another site than the frames, to try them in separate processes.

## Grey rectangles and lag on a canvas of tall live frames
**Signal:** a trace of the desktop app on `landing/` shows ~200 drawing layers, ~1.5 Gpx of layer area, 1.5 GB of tile memory, and layers of 44k to 80k px. **Cause:** `border-radius: inherit` on the frame's `iframe` and `.shot` clips a 25k px page with a rounded rect, and the compositor gives it a render pass the size of the page. **Move:** round the corners with four small cover pieces (`.corner`) and keep `border-radius` only on the shell around a checkerboard (`.snug`). Measure with `desktop/test/repro.mts` style runs (`layerMpx`, `hugeLayers`, `tileMemPeakMb`), not by eye. Culling sections inside the frame did not move those numbers.

## dev goes red between releases because CI runs only on main and release PRs
**Signal:** the release PR to main fails on tests nobody touched: docs covers missing, a local `undo` shadowing the imported one (stack overflow in every framework e2e), a test that expects the Ask prompt while the default is Auto, `GITHUB_ACTIONS` making the telemetry notice "automated", the agent turn diff listing `.feega/chats`, a billing harness stub without the Stripe Sync columns. **Move:** open the release PR early and read every red job; run `node --experimental-transform-types landing/scripts/docs-covers.ts` after adding docs pages and keep only the new files; a test that depends on a default sets it explicitly; a test that stubs the automation env clears every marker in `AUTOMATION_MARKERS`.

## The background count misses subagents, or counts every tool call

**Signal:** the indicator stays at 0 while Claude Code runs Task calls, or counts reads and greps as agents. **Cause:** a subagent is an ordinary ACP `tool_call` titled with its description (never `Task`), kind `think`; only `_meta.claudeCode.toolName` (`Task`, `Agent`) or `rawInput.subagent_type` marks it, and the calls it makes carry `_meta.claudeCode.parentToolUseId`. A `tool_call_update` repeats none of this. **Move:** `toolOf` in `acp-session.ts` keeps `subagent` and `parent` from the first call; `subagentTracker` counts while the call is pending or running. Test: `marks the Task calls as subagents and their child calls with the parent`.

## A harness shot that picks an element waits 30 s in a fresh worktree

**Signal:** `locator.boundingBox: Timeout 30000ms` on `pickAt(h1)` while the fixture dev server never paints the frame. **Move:** a shot that only needs the agent panel skips `pickAt`; the rail and the chat work without a selection. In a fresh worktree the webview and launcher come from `inspect/build.mjs` (the extension bundle step fails without `@babel/preset-typescript` until dev has the externals fix).

### The webview harness has its own host handlers: a new `ToHost` message does nothing in a screenshot run until `inspect/test/harness.mts` answers it
**Signal:** a feature works in unit tests and the shots show it missing (paths stay plain text, no reply message). **Move:** add the handler to the harness next to `AiImageGet`. Also: `PANEL_PORT` moves the harness when another agent holds 5999, and `node build.mjs` needs `npm i --no-save @babel/preset-typescript` in a fresh worktree.

## A real-session e2e of the agent worktrees sees no page cards, then no agent

**Signal:** `[data-testid=pages-canvas] [data-key^="/::"] iframe` never appears, or the new worktree fails with "the agent supervisor did not start". **Cause:** starting an agent task puts the editor in Flows (placeholder cards only), and the default `feega.agents.keepRunning` is `always`, which needs the detached supervisor. **Move:** click `design-mode` before reading frames; write `feega.agents.keepRunning: whileOpen` into `FEEGA_SETTINGS_FILE`; put a fake `opencode` script on a PATH that still has `node` (`inspect/test/live-worktrees-e2e.mts`).

### Chat replies arrive in big blocks, or jump while they grow
Signal: the agent reply appears in lumps, or a code block or table flickers and repaints on every chunk. Check the adapter first: `claude-agent-acp` sets `includePartialMessages: true` itself and `codex-acp` forwards `item/agentMessage/delta`, so the chunks arrive small. The loss is in Feega: one `postMessage` and one whole-message `{@html}` per chunk. Move: `chunk-coalescer.ts` joins Text/Thought chunks within one frame (16 ms) and flushes before any other event; `markdownParts` splits at blank lines outside fences so finished blocks keep their DOM and only the live tail repaints. Guards: `chunk-coalescer.test.ts`, `does not touch a finished paragraph while the next one grows` in `ai-stream.dom.test.ts`, shots in `inspect/test/ai-stream-shots.mts`.

## The main agent waits for its subagent, and the chat looks stuck
**Signal:** the chat stays Busy and the composer waits while a Task or Agent call runs. **Cause:** not Feega. The ACP `session/prompt` of Claude Code returns only when the turn ends, and a foreground Task call is part of the turn; Feega hears its calls live (`keeps the turn open while a foreground Task call runs, and still hears the calls it makes`). **Move:** work that should not hold the turn goes through `feega_delegate`, which starts another chat (own worktree by default) and returns at once; its result comes back through `converse`, so an idle parent gets a new prompt and a busy one gets it after its turn. A run in flight counts as `running` from the call (`delegating`), not from the first `busy`, or the indicator and the limit miss the gap while the agent connects.

## Steering never reached Claude Code or Codex: chats run behind the detached supervisor
**Signal:** a message sent mid-turn shows as queued and arrives only at turn end, although `claude-agent-acp` and `codex-acp` both advertise `_meta.steering.supported` and answer `injected` in flight. **Cause:** `keepRunning` defaults to `always`, so every chat opens through `detached/client.ts`, whose session had no `steer` and whose wire had no steer op; the in-process tests passed because they open `openAcpAgent` directly. **Move:** a delivery feature is tested through `detachedRuns` as well (`steers a running turn through the supervisor`). Mid-turn delivery for non-steering agents interrupts at the next step (`step.ts`), never inside a file write or while a subagent runs.

## Opening a second Feega window killed the first one agent run
**Signal:** a chat fails mid-turn with `the agent supervisor stopped` while another Feega, desktop or editor, was just opened on a different project. **Cause:** `~/.feega/runs` is shared by every project; `reattach()` stopped any live run whose chat it did not know, so the second window stopped the first window run. **Move:** only stop a run whose `cwd` is inside this project (`leaves alone the run of a chat that belongs to another project`). Tests that open two hosts give them different roots.

## A board in one iframe freezes the canvas, and its script is dead in the panel

**Signal:** after one click on a board item, wheel and pinch no longer pan or zoom the canvas (the first version), or items never move and nothing reaches Properties in VS Code and the desktop app (#4071). **Cause:** the board was one `srcdoc` iframe. Once the pointer is over an iframe, wheel and pointer events go to its own document and never reach the canvas listener; and a `srcdoc` iframe inherits the panel CSP (`script-src 'nonce-…'`, `panel-html.ts`), so its inline `<script>` never runs while `test/harness.mts`, which has no CSP, passes. **Move:** render items as native canvas nodes, and give only a real app view or graphic frame its own iframe with `pointer-events: none` until it is entered; never put a script in a srcdoc page. Test: `desktop/test/boards-e2e.mts` clicks every item kind in the built desktop app and asserts pan and zoom still work with the pointer over it. Credit: the CSP diagnosis comes from #4071.

### A Svelte `Map` of stores renders once and never again

**Signal:** a window or column whose chat store is created in an effect never appears, while the model says it is open. **Cause:** the template reads `stores.get(slug)` from a plain `Map`, which is not reactive; the first render sees `null`. **Move:** read a reactive value (the `$state` slug list) in the same getter (`chat-windows.svelte.ts`, `store`). Same file: `claimNext` has one slot, so create chat stores one at a time and wait for `store.chat`.

### A render error in a rarely used branch freezes every later update

**Signal:** after a resize, a docked chat keeps its old size, the page stays responsive, and the console shows an unrelated error such as `PanelLeft is not defined`. **Cause:** the phone layout was keyed off the canvas width, a docked chat narrowed the canvas into it, and its template used an icon nobody imported; Svelte aborts the flush at the first render error. **Move:** read `pageerror` in the Playwright script and key layout switches off the window width, not the space a panel leaves.

## The editor threw while loading after a merge in `App.svelte`

**Signal:** the webview is blank or the page cards never appear, the build is green, and the console shows `ReferenceError: <name> is not defined`. **Cause:** resolving conflicts in `App.svelte` dropped or duplicated an import line (#4089 lost `customOf`); the Svelte build does not report undefined names, so only a runtime load shows them. **Move:** after resolving conflicts in a component, load the editor once (harness or the built app) and look at it. `inspect/check-names.mjs` now runs inside `inspect/build.mjs`: it compiles every component and fails the build on TypeScript errors 2304, 2552 and 18004. It found the three missing ones (`driftFixPrompt`, `PanelLeft`, `PanelRight`) on first run.
### `x ??= {}` on a `$state` record returns the raw object, and writes through it are not reactive

**Signal:** data arrives (the reply is logged) but the rows stay on "Reading…". **Cause:** `const mine = (trees[id] ??= {})` yields the plain object just assigned, not the proxy, so later writes bypass Svelte. **Move:** assign, then read back: `trees[id] ??= {}; const mine = trees[id];`.

### Un cambio di modello via supervisor "riesce" anche quando fallisce
Segnale: `setConfig` sul client detached non lancia mai, riporta l'errore come evento `Failed`; chi aspetta
il risultato (es. lo switch al modello nuovo) crede di avercela fatta. Mossa: i comandi di cui serve
l'esito rifiutano la promise (`refused`), non emettono. Un test con l'agent finto *attraverso* il
supervisor lo prende; uno diretto su `openAcpAgent` no.

### Un test reale col supervisor in una cartella temporanea lunga non parte, senza errori
Segnale: la chat nasce e sparisce dopo qualche secondo, "No chats yet". Causa: il socket Unix
`<FEEGA_RUNS_DIR>/<chat>` supera i 104 caratteri (`/var/folders/...`). Mossa: `FEEGA_RUNS_DIR` sotto `/tmp/xx`.

### Un popover nel portale finisce sotto le finestre chat
Segnale: un menu (modello, "More models") si apre ma il clic va a `ai-thread`. Causa: `Popover.Portal` lo
mette in `body`, il `.layer` delle chat ha z-index 44 e il menu aveva 40. Mossa: ogni menu in portale usa
`var(--ui-z-popover)`; `layer-order.test.ts` lo tiene sopra il layer delle chat.

### Playwright `connectOverCDP` non vede una view creata dopo la connessione
Segnale: l'editor Electron parte ma lo script non lo trova mai. Mossa: riconnettersi a intervalli finché
compare la pagina col testid dell'editor.

### Board e2e: read a clean board, and an edit inside a board item is not held for review

**Signal:** `desktop/test/boards-component.mts` fails "the component is an item of the board" although the item is on screen: `boardOf()` read an older `.feega/boards/*` folder left in the temp project. Also: a colour changed inside a component item shows live but never reaches the source. **Cause:** `held()` in `inspect/src/host/session.ts` queued a Preview and waited for a click on edits to shared components. **Move:** the test deletes `.feega/boards` first; edits whose route is the mount page (`fromBoardItem`) skip the hold, since the item bar already says "every variant changes". Real Claude finds the editor only when the project path is the realpath (`/private/tmp`, not `/tmp`).

## A toast in the page editor is invisible

- **Signal**: a toast shows in Flows but never in the page editor, or cannot be clicked.
- **Move**: the toast lives under `.backdrop` (`visibility: hidden` there). Give it `visibility: visible` and a z-index above the canvas.

### Driving the app socket from Node: `ws` rejects the React Native constructor

**Signal:** `An invalid or duplicated subprotocol was specified` when `mobile/src/transport/socket-link.ts` opens a socket under `ws`. **Cause:** the app calls `new WebSocket(url, null, { headers })`; `ws` reads `null` as a protocol. **Move:** in the test, subclass `ws` and pass `protocols ?? []` (see `relay/e2e/owner-chat.e2e.test.ts`). Also: `expo/tsconfig.base` is missing without `mobile/node_modules`, so Vitest from `relay/` needs `oxc: { tsconfig: false }`.

### A board "at rest" still burns a core: look at the launcher and the rail first

**Signal:** `ps` shows 90-120% CPU for an editor with a board open and nothing moving, mostly in `cli.cjs` (the launcher), the rest in renderer and GPU. **Cause:** the component scan built a new `Scopes` per component and re-resolved every import (80 s of one core on landing); `AgentRail` faces looped `requestAnimationFrame` forever; skeleton cards for frames not yet loading ran an infinite `shimmer`; board views never received `REST`. **Move:** profile every process before touching the webview; one `Scopes` per scan; `still` on idle faces; shimmer only while `loading`; boards post `REST` through `restsNow`. Test: `desktop/test/boards-rest.mts`.

### A second Feega window is not a second connection to the host
**Signal:** a two-window board test passes or fails for a bare page that has no connection to the host. **Cause:** the desktop app is single-instance with one window and one tab per folder (opening the same folder focuses its tab), and `npx feega` always starts its own host on its own port. Two hosts share a board only through the files and the lock. **Move:** test with the desktop window, a browser tab on the `npx feega` url and a browser tab on the desktop editor url (`desktop/test/boards-twowin.mts`); never a page without the websocket.

## The editor e2e passes locally and fails in CI: the local run restores saved prefs

**Signal:** `editor.e2e.mjs` / `editing.e2e.mjs` green on your machine, red on a fresh runner, around a click or an address typed right after the load. **Cause:** the editor keeps its state (mode, routes) under `~/.cache/<feega dir>/<hash of the app root>`; a second local run starts from a saved Design mode and never meets the race. In the webview, `ToView.Routes` can arrive before `ToView.App`, and `App` used to wipe the routes (`replacesProject`). **Move:** run the e2e with `XDG_CACHE_HOME=$(mktemp -d)`. Before diagnosing, check that `npm ci` did not skip dev dependencies (`node npx/build.mjs` failing on `@babel/preset-typescript` means it did). A fake fifo made of a regular file hides a reader that stops at the end of the file: use a real `mkfifo` and start the fake writer late. A poll that returns at the first sign of a write (the file changed) is not a signal that the webview has re-read it: Remove fill pressed in that gap diffs against the stale pick and writes nothing. After an edit that the next click builds on, wait the settle time, and poll the effect, not the cause (the selected layer row, not only the DOM count). The product no longer loses that click: App sets `rereading` from an edit until the settle re-read, and `afterReread` in `Properties.svelte` holds every handler that diffs against `pick.styles` until then (`Properties.reread.svelte.dom.test.ts`). A new handler that compares with `pick.styles` goes through `afterReread`.

## Two limits on the same phone message end up as two rules that disagree

**Signal:** a phone message passes one check and is refused by another, or a refusal leaves the app waiting with no answer. **Cause:** a second allow-list (`phone-limits.ts`) grew beside `phone-standing.ts`, and the stamp `via` was taken from the phone. **Move:** one validator per kind in `phone-standing.ts` (shape, length, `guardedPath` for files); project-dependent checks (chat ownership, real path inside the project) in `phone-scope.ts`; the host stamps `via` itself and answers every refusal with `message-refused`. Tests: `phone-standing.test.ts`, `phone-scope.test.ts`, `phone-session.test.ts`.

### The simulator shows old code: Metro started through a symlinked folder stops seeing edits
**Signal:** the app on the simulator ignores a change you made minutes ago, and the bundle from `localhost:8081` has no trace of it (`curl` it and `grep`). **Cause:** Expo was started from a symlink to the worktree, and its file watcher missed later edits. **Move:** start `expo start` from the real path, or kill and restart it after each edit, and grep the bundle before trusting a screenshot.
**Signal:** `editor.e2e.mjs` / `editing.e2e.mjs` green on your machine, red on a fresh runner, around a click or an address typed right after the load. **Cause:** the editor keeps its state (mode, routes) under `~/.cache/<feega dir>/<hash of the app root>`; a second local run starts from a saved Design mode and never meets the race. In the webview, `ToView.Routes` can arrive before `ToView.App`, and `App` used to wipe the routes (`replacesProject`). **Move:** run the e2e with `XDG_CACHE_HOME=$(mktemp -d)`. Before diagnosing, check that `npm ci` did not skip dev dependencies (`node npx/build.mjs` failing on `@babel/preset-typescript` means it did). A fake fifo made of a regular file hides a reader that stops at the end of the file: use a real `mkfifo` and start the fake writer late. A poll that returns at the first sign of a write (the file changed) is not a signal that the webview has re-read it: Remove fill pressed in that gap diffs against the stale pick and writes nothing. After an edit that the next click builds on, wait the settle time, and poll the effect, not the cause (the selected layer row, not only the DOM count).

### Board views stay on "Rendering..." and Zoom to fit does nothing: an effect restarts the camera every frame

**Signal:** after selecting an item from the layers list, views and frames never go live, Zoom to fit seems dead, `canvas-frame` stays `data-live=false`, and the camera moves a little every frame for seconds. **Cause:** the `boards.reveal` effect in `BoardCanvas.svelte` called `shell.focusOn`, which reads `view` synchronously; the effect subscribed to `view`, so each glide frame re-ran it and restarted the glide. The view never settled, so the live set stayed frozen on the first view. **Move:** read reactive state first, call imperative camera methods inside `untrack`. Test: `desktop/test/boards-final.mts` (step 4 waits for a live view after a list click).

### Resuming an imported chat wrote into the person's own Claude Code or Codex session

**Signal:** the hash or mtime of a file in `~/.claude/projects/` or `~/.codex/sessions/` changes after an import with Resume, a message in Feega, or a reopen. **Cause:** Resume went through `session/load` with the original session id, so every turn was appended to the original. **Move:** `ChatRecord.forkOf` holds the source id until the first open; `openAcpAgent` sends `session/fork` (capability `sessionCapabilities.fork`), and the chat keeps only the copy's id. An agent that cannot fork falls back to the summary. Measure with a temp project and `claude -p`; vitest sets `MODE`, so don't use it as an env switch in a measuring script. Tests: `acp-session.test.ts`, `ai-chat.test.ts`.

### A big board item lands cropped, and a slow view says "Can't read"

**Signal:** a 1080x1350 frame that is pasted, entered from a tree row, or added by Claude sits at 100% half off screen; a view's row is red "Can't read" though the page draws fine. **Cause:** only adds from the bar asked for a reveal (`addItem` did not), a tree click inside a frame revealed the element box instead of the frame, Claude's file write never reached the camera, and a view that missed the tree read was marked failed at once. **Move:** `addItem` reveals on the open board; `revealView` (pure, `canvas-view.ts`) fits the item in the zoom-to-fit insets only when it is not already whole, never past 100%; `boards.arrival` moves the camera for an item that appears in a refresh only if the person has not touched it; a silent view is `Loading…` and is read again on wake, red only after three misses (`unanswered`), with a Retry. In the desktop test script, edit the steps file but not helpers it imports: `import()` caches them, so add `?t=` to the nested import too.

### Esc ended a text edit in a board view and left the view too

**Signal:** after typing in a text inside a board view and pressing Esc, the next click on the heading selects the frame and nothing edits. **Cause:** the bridge's window listener saw the Esc after the edit had already removed `contenteditable`, so it forwarded it to the host as "leave the frame". **Move:** the edit's own key handler stops that Esc (`bridge.js`, test in `bridge-edit.test.ts`). Dev-server errors `ERR_CONNECTION_REFUSED` in a long desktop run mean the project's server was killed from outside (other agents share the machine): rerun before blaming the product. `desktop/test/boards-text-edit.mts` repeats the heading edit in five situations and 12 points.

### A run in a project without a `.gitignore` counted `node_modules` as changes

**Signal:** a worktree run or turn reports thousands of changed files in a project with no `.gitignore`, all under `node_modules`. **Cause:** the change count came from `git status` of the whole tree, and nothing ignored the dependencies. **Move:** judge a run on a project without `.gitignore` knowing `node_modules` is counted; add the `.gitignore` before the run when measuring or testing.

### Stopping a run left its chat "running" on the phone

**Signal:** after Stop, the row is gone but the chat list still shows the chat as working. **Cause:** `ai.halt` stopped the session but never cleared `busy`. **Move:** `halt` by id clears `busy` and posts the state (test `a chat halted by a stopped run is no longer running`). Maestro cannot tap a button by its text when the button has an `accessibilityLabel`; select by that label (`Stop.*`).

### The editor build failed with `"join" is not exported by __vite-browser-external`

**Signal:** `inspect/` build fails after a webview file gained a value import from `host/`. **Cause:** the webview bundle imported a host module that pulls `node:path`, such as `acp-agents`. **Move:** the webview imports only types or string constants from host code (`FEEGA_AGENT`), never values from modules using node builtins.

### A merge from `dev` dropped a message route silently

**Signal:** a host message is posted and the panel never changes, with no error. **Cause:** the merge kept dev's `App.svelte` route table and lost the `[ToView.X]` row. **Move:** after merging, drive the screen once; the screenshot run caught `ToView.AiCredits` missing.

### The Send button ignored taps with the keyboard open in a Debug build

**Signal:** in the simulator, Maestro taps on the orange Send button do nothing while the keyboard is up, though the "+" button beside it works and Send works with the keyboard closed. **Cause:** not the app: the Debug dev client draws a floating grey gear that swallows touches near the right edge, and it is absent from a release build. **Move:** drag the gear to a corner first (then Send by point lands, seen with a visible marker in the field), and do not change the composer.

### A board in a stopped app goes white and every view says "Can't read"

**Signal:** the dev server exits while a board is open; views turn white, the list shows red "Can't read" with no reason. **Cause:** tree reads and replays kept running against a dead page and failed three times, and the dev-server notice (logs and all) sat over the layers list. **Move:** while the app is not Running the board holds the last pictures, skips reads, and shows one line with Start; when it is steady again (2.5 s) the views reload and failed rows are retried. A flapping server in a test (killed in a loop) purges frame pictures on each recovery: space the kills.

### The right bar gave way and nothing could open it

**Signal:** docked chat at 1000 px, the right panel gone, the toggle pushed off the window or hidden on boards. **Cause:** the panel yielded without a manual override, the top bar centre could not shrink, and boards hid the toggle. **Move:** a hand toggle while it yields holds the panel open until the window grows (`rightToggled`).

**Cause:** the panel yielded with no manual override, the top bar centre could not shrink, and boards hid the toggle. **Move:** a hand toggle while it yields holds the panel open until the window grows (`rightToggled`).

### Stop on a delegated agent left eight processes and its worktree for eleven minutes

**Signal:** after Stop on a delegated agent, `ps` still shows its supervisor, `claude-agent-acp`, `claude` and the MCP servers (Spline, rea, feega) for about 660 s, and its empty worktree stays in the list. **Cause:** the row's Stop sends `ai-cancel`, which only cancels the turn; the process then waits for the same idle rule as any finished chat (`IDLE_AGENT_MS` 10 min, then the supervisor lingers 60 s). **Move:** `cancel` on a chat with a parent ends its agent (`endAgent`) and tells its run (`runs.stopped`): a worktree with no change and no ignored file is removed, any other stays for review, and one that cannot be inspected stays. A chat whose worktree was removed answers again in the project folder, with its conversation. Tests: `ai-chat-stop.test.ts` (through the supervisor), `runs.test.ts`, `run-router.test.ts`.

**Also measured:** the idle rule already ends a finished normal chat, delegated chat and worktree run after 660 s, and the fifth chat closes the oldest idle one (`MAX_LIVE`). A project that git-ignores `.feega` makes `delta` fail (`git add` refuses the excluded link), so its runs show Failed and are never removed.

## A variant of a page that imports `x.html?raw` shows a Vite parse error

**Signal:** the variant frame is white and prints "Failed to parse source for import analysis ... .html?feega-variant=<id>"; the base page is fine. **Cause:** `variantServing.specifiers` rewrote every import of an own file to `path?feega-variant=<id>`, dropping the query (`?raw`, `?url`), so the HTML was parsed as JS. **Move:** imports that resolve with a query are left alone; test `renders a variant of a page that imports a file with a query like ?raw`.

## A second subscription on the customer changed what every "the subscription" read meant

**Signal:** a team with Pro and a credits plan lost its seats, its Cloud entitlement or its trial, or kept being charged after the account was deleted. **Cause:** `billing_subscriptions`, the org link trigger, the invoice grant trigger, `hadSubscription` and account deletion all assumed one subscription per customer. **Move:** add-ons are recognised in one place (`addon_kind` in SQL, `isAddOnLookupKey` in code); the Pro view leaves them out and `billing_addon_subscriptions` reads them by kind. Every reader of subscriptions is listed in `subscription-readers.test.ts`: a new one fails that test until it says which subscription it means.

## A generated file committed minified fails its own freshness test

**Signal:** `sdk.test.ts` says the committed `sdk-script.ts` is stale right after regenerating it. **Cause:** esbuild `minify` renames identifiers in an order that changes between runs. **Move:** a file that is committed and compared with its build is built without `minify`.

## `vitest --maxWorkers=2` alone crashes here

**Signal:** `RangeError: options.minThreads and options.maxThreads must not conflict`, no test runs. **Move:** pass `--minWorkers=1` with it.

## Two currency spellings: `USD` from Stripe and the request, `usd` in the credit tables

**Signal:** a team billed in dollars sees euro credit packs. **Cause:** `Currency` is `'USD'`, `CreditCurrency` is `'usd'`, and a strict compare fell back to euros. **Move:** go through `creditCurrencyOf`, which lowercases, and test with the uppercase value.

## A non-persistent Vercel sandbox loses its files on stop

**Signal:** a commit made inside the machine before a stop is gone when it reopens. **Cause:** `persistent: false` skips the snapshot, and no token in the machine can push. **Move:** a stop that must not lose work refuses while `changesProbe` is above zero, or waits for the save-out function.

## A feature "off until the secret is set" turns on at the next release

**Signal:** a gate reads an env var such as `COMPOSIO_WEBHOOK_SECRET`; production already has a variable of that name, left months ago by an older product. **Cause:** the name was picked without looking at what production holds, so the gate is open with a wrong value and maybe before its tables exist. **Move:** before writing "off until X is set", list the names already set in production (names only) and pick one that is not there, with no fallback to the old one. Test `old-secret.test.ts`: with only the old variable set, the routes answer 503, the cron skips and the catalog says unavailable.

## A component on a board comes out tiny and cannot be enlarged

**Signal:** a component made of `100%`, `100vh` or absolute parts shows in a small box with no handles, and its text is blurry. **Cause:** the item box followed the content size, and such a component has none: the canvas wrapped its root to fit the content, so a percentage had nothing to resolve against. The resting picture was taken at screen density only, ignoring the zoom, and was not retaken after a resize. **Move:** every component has an area; a side is fixed (the page viewport is the area) or hugs; first size comes from measuring it in two containers (`probeFill`); pictures are taken at `sharpScaleOf` and retaken when `needsRetake`. Tests: `board-area*.test.ts`, `board-probe.test.ts`, `mount-area.test.ts`, `board-sharp.test.ts`.
## The Save As window opens by itself for a file the page downloads on load

**Signal:** macOS "Save as" for `Feega-mac-arm64.dmg` appears while nobody clicked; the landing's `/download/thanks` is in the app map. **Cause:** Feega opens every project page by itself (canvas frames, pictures, checks, resting-frame wakes) and the page does what a page does: a hidden iframe to the file, `alert`, `window.open`, `mailto:`. **Move:** a page shown for editing is a frame with `canvasFrame` (`inspect/src/page-effects.ts`: `sandbox` without `allow-downloads` and `allow-modals`, `allow` that denies camera, microphone, location, full screen and clipboard); only the Play frame (`name="feega-play"`) is bare. A new `<iframe>` or `createElement('iframe')` of a project page takes `canvasFrame` / `guarded()`. The desktop adds a second wall (`page-guard.ts`: downloads, permissions, windows, schemes held unless the tab is Playing). Probe with `desktop/test/page-effects.mts`; its own `will-download` listener cancels, so no Save window opens.

### The editor is busy at rest: an animation in the page wakes the whole panel

**Signal:** menus and typing in the chat are slow with nobody touching anything, and faster on a page with no animation. **Cause:** the page tree carried the size of every element in pixels, so a blinking dot sent a patch several times a second; App rebuilt its outline, probed every text again and woke a chain of derived values once per answer. **Move:** count before reading code: wrap `update_reaction` in `svelte/src/internal/client/runtime.js` with a Vite plugin, group the runs by `reaction.fn` and list which `deps` have a newer `wv` than the reaction. The first value of the chain is the culprit, not the ones that run most. Send only what someone reads, write a batch in one go, and give back the same reference when the content is the same (`keep-same.ts`). Guards: `outline-probe.test.ts`, `bridge-tree.test.ts`.


## Desktop rest, hidden and memory numbers come out 10x too high

**Signal:** a Playwright `_electron` run says the window in front burns 3 cores, the hidden one burns as much, and the renderers hold 2.4 GB; a run with no Playwright says 0.1 to 0.9 of a core in front, 0.12 hidden. **Cause:** an attached CDP session keeps pages visible and busy, so Chromium never throttles them and a hidden window looks awake. **Move:** measure rest, hidden and memory only with `--inspect` on the main process and `ps -o time` plus `footprint`; Playwright is for phases (start, clicks), never for idle numbers. Instrument that works: `process.getBuiltinModule('module').createRequire('/x/y.js')('electron')` through the inspector hides the window.

## A board change that passes its unit tests leaves handles behind

**Signal:** after moving an item, handles or an outline stay where it was, or the bars stop updating, on every kind of item. **Cause:** a snippet passed to a child as an arrow function (`actions={() => itemActions(tile)}`) is called by Svelte with the anchor, so the tile is undefined and every render throws; the selection layer stops updating. Unit tests never render it. **Move:** before any PR on boards, build the desktop app and run `desktop/test/boards-component-box.mts` (`PROJECT=<copy of landing with node_modules> SHOTS_DIR=<dir> FEEGA_HOME=<dir> ELECTRON=<electron binary> npx tsx desktop/test/boards-component-box.mts`): it drags, nudges, undoes, multi-selects, aligns, zooms to 50 and 200 and reopens one item of each kind, compares the outline and handles with the drawn box and fails on any page error.
## A canvas trace shows freezes that nobody sees

**Signal:** a gesture bench reports gaps of 300 to 1000 ms while every thread is idle, or one page task of 14 s with other tasks nested in it. **Cause:** four traps. (1) Playwright attached to the desktop app pauses each new page frame since `Origin-Agent-Cluster` made it its own target. (2) A zoom sweep that hits the 2 % or 400 % limit moves nothing. (3) A pan past the end of a page still loading (900 px tall) leaves nothing to repaint: the display compositor says `Draw skipped.`. (4) `Display::DrawAndSwap` is only the order; the wait is in `SkiaOutputSurfaceImplOnGpu::SwapBuffers` on the GPU thread. **Move:** `node --experimental-transform-types desktop/test/canvas-120.mts` drives the app from its own main process (`contentTracing`, `sendInputEvent`), counts a gap only if the camera moved, and `STALLS_FOR_MS=60000` lists the long tasks per thread. Alternate builds with `DESKTOP=<other build>/desktop`.

## The canvas stops while Feega photographs a page

**Signal:** right after opening, or 1.5 s after a change, page tasks of 700 to 1200 ms and GPU flushes of 150 to 230 ms with `DoReadbackARGBImagePixels`. **Cause:** `domToPng` clones the page, reads back every `<canvas>` and draws a picture up to 15,000 px tall. **Move:** `calm.ts` is the one place that knows the hand is moving: `await calm.rest()` before anything heavy, `calm.run(work)` for what lands. Pictures, page probes, drift inspections and project reads use it.

## A resting picture lacks what the live page has

**Signal:** the picture of a page is missing an element the live page shows (the smiley in the landing title) on every device. **Cause:** the picture was taken before hydration, and a clone of the DOM cannot copy canvas, video or mid-animation elements anyway. **Move:** on desktop `pageSnap` takes the browser's own capture in a hidden window after `networkIdle`, a quiet DOM and finished animations. `desktop/test/page-snap.mts` checks a fixture with a fixed header, canvas, video, WebGL, an animation, an element added after load and a page past 10,000 px.

### A page inside the editor scrolls in steps, or a box in it does not scroll

**Signal:** a wheel over the live page moves it late and with no momentum; an inner `overflow: auto` box never moves, the whole page does. **Cause:** something in the editor lies over the iframe, takes the wheel and asks the page to `scrollBy`. A blocking `wheel` listener on any ancestor of the iframe has the same cost with no overlay at all: its region covers the iframe too. **Move:** the pointer goes to the iframe (`native` in `CanvasShell.svelte`), the page forwards the events as data (`packages/source-map/src/page-input.js`) and the editor replays them on `.hit`, so the handlers do not change. The listener on the canvas is passive while the page has the pointer. Measure with `--disable-features=MacWebContentsOcclusion`: a covered window drops frames and looks like a bug.

### A Svelte component behaves differently after `use:` is removed from an element

**Signal:** frames never load in `canvas-shell-live.dom.test.ts` after an action became an `$effect`; no other line changed. **Cause:** Svelte runs the `bind:` of an element that has a `use:` later than one that has none, so `bind:clientWidth` arrived before the effects that read it. **Move:** keep the action and give it an `update`.

### A board edit was undone by an answer from the disk

**Signal:** shrink an item, drag it, drag it again, and the last drag is reset; a deleted item comes back; typed text in the SEO panel vanishes. **Cause:** a `list` answer replaced the whole state (`boards.list = reply.boards`) while a gesture was in memory or a save was in flight, and `pending()` did not count gestures. **Move:** the person's state is the truth. Merge answers item by item and field by field against the last disk state known (`board-merge.ts`, `three-way.ts`), drop an answer if a write started or ended since it was asked, send only the fields the person changed, retry a failed save from the difference and say so. Tests: `boards-state.race.test.ts`, `boards-state.property.test.ts`, `flows-state.race.test.ts`.

## The Design icon is lit but the board stays on screen

**Signal:** clicking the first rail icon from Flows with a board open changes the top bar and leaves the board in the main area. **Cause:** the rail and top bar read `editorMode`, the main area read `shown`, `pageFocus` and `boards.open`; an open board won over the mode. **Move:** the place is `editorMode`; the main area, side bars and right bar read `boardUp` (`boardUpAt(editorMode, boards.open)`, table field `boards` in `MODES`). A board left behind stays open in `boards`, unmounted, and returns as it was. Held by `editor-mode.test.ts`.
## The editor is on screen but nothing answers

**Signal:** menus open, but edits, pages and data never come back; the desktop tab still says ready. `~/Library/Logs/Feega/diagnostics.log` has a `host-exit`, with a `host-crash`, `host-rejection` or `host-handler-failed` before it. **Cause:** the host is its own Node process: one rejected promise or one handler that throws ends it, and the desktop only looked at its exit while starting. **Move:** read the log first. Handlers are awaited and caught in `editor-server.ts`, stray rejections in `host-health.ts`; `tabs.ts` starts the host again on the same port, and the page hands over the messages it held. Held by `host-exit.test.ts` and `editor-server.test.ts`.


## A board of many pages stops at "Rendering…" with the computer idle

**Signal:** 11 to 18 pages of 25 or 50 are drawn, the rest wait for ever, and nothing uses the processor. **Cause:** `modern-screenshot` waits for every image and video of the page, up to 30 s each, also outside the picture. An image with `loading="lazy"` below the fold never loads in a frame nobody scrolls. Pictures were taken one at a time and a live place was freed only by a picture, so a few such pages blocked the board. **Move:** the capture makes lazy images eager for its duration and waits 2 s per media (`capture.js`). `picture-lane.ts` gives a page 5 s, then the turn goes to the next. Measure with `npx/test/board-strain.mts`: headless, on a copy of the project marked with `.strain-copy`.
## A test calls the real Keychain or keeps the Mac awake, and nothing fails
**Signal:** a Keychain prompt appears while the suite runs, or `caffeinate` is alive after it. **Cause:** a fake left out one port (the key cache in `sign-in.test.ts`), so the default reached `security`. **Move:** `src/test/no-host-side-effects.ts` runs before every test: HOME and FEEGA_HOME point at a temp dir, and `security` or `caffeinate` through `child_process` throws. A test that trips it injects the port; it never allows the command.

## An agent finished work vanishes when the editor closes

**Signal:** a run waiting for review is gone after closing the editor with "Only while the editor is open", or after a start where the store of saved runs read empty; the `feega/agent-*` branch and worktree folder are deleted. **Cause:** `closeAll` and `sweep` removed worktrees with `git worktree remove --force` and `branch -D` without asking whether they held anything. **Move:** automatic paths go through `Worktrees.held`, which keeps anything with commits no other ref has or with changes in the folder, and `sweep` adopts it back as a review row from git. Only `reject` and `approve` (the person) call `remove`. A new place that removes a worktree or branch declares its guard. `unpeek` follows the same rule for compare worktrees: one with edits or its own commits stays. Held by `runs-never-delete.test.ts` and `git-worktrees.test.ts`.

## A recursive remove takes its folder name from outside

**Signal:** `removeOverlay(root, "../..")` removed the project root. **Cause:** the id was joined into a path without checking it is one folder name. **Move:** any `rm -r` on `join(base, name)` first requires `basename(name) === name` and not empty, `.` or `..`. Proposal ids, flow slugs and routine ids read from the repo take the same check (`plainName`). Held by `variant-overlay.test.ts` and `repo-ids.test.ts`.

## An edit that touches several files stops halfway

**Signal:** after a full disk, a permission error or a crash, some files carry the edit, one may be cut short, and undo does not know. **Cause:** `writtenAll` wrote each file in place with `writeFile`, in parallel, and recorded the undo step afterwards. **Move:** `atomic-write-all.ts` stages every file in a temp beside the target (following symlinks, keeping mode and bytes), renames them, and on any failure puts every file back and names the one that refused. `writtenAll` records the step before the write and takes it back on failure. A read-only file is refused before anything is touched. Cost: about 0.3 ms more per single-file write (measured 0.14 to 0.49 ms). A file in a read-only folder, with more than one link or owned by another user is written in place with its old bytes kept in memory. Temporaries are hidden files ending `.feega-tmp`; `stale-temps.ts` removes those older than an hour at start, and the git panel skips them. Held by `atomic-write-all.test.ts`, `file-edits-atomic.test.ts` and `stale-temps.test.ts`.
## dev stays red because nothing runs on a merge to dev
**Signal:** a release PR fails on tests a merged PR broke days ago (the branch panel read the old status format; two tools without an action class; 3 real type errors under CI's `.env`). **Cause:** CI runs only on main, so a merge to dev is never checked. **Move:** `npm run check:touched` before every merge to dev: tests of the changed files and of their direct importers, plus svelte-check of the touched project (errors in changed files only), killed at 120 s. It lends `.env.example` as `.env` for the check and removes it.

## A check piped into grep prints nothing and looks green

**Signal:** `timeout 300 npx tsc … 2>&1 | grep penpot` prints nothing, read as "no type errors". **Cause:** macOS has no `timeout`; the shell's "command not found" went into the pipe and grep dropped it, so the check never ran. **Move:** read the exit code or a summary line (`svelte-check found`, `Tests  N passed`) before filtering; on macOS run without `timeout` and use the tool's own time limit. When `check:touched` reports type errors in a whole file, compare with `origin/dev` in a detached worktree before calling them yours.
## A Svelte component declares an enum and the whole page fails to compile
**Signal:** the page shows the Vite error overlay "TypeScript language features like enums are not natively supported"; unit tests stay green because they never compile the component. **Cause:** `enum` written inside a `.svelte` script (CmsSite `Problem`, ConfirmNotice `Phase`). **Move:** an enum lives in a `.ts` file next to the component and is imported. Open the view once in a browser before merging UI.

## Credits granted per invoice add up inside one billing period
**Signal:** a team adds a seat mid-month and the monthly bucket shows 1,500 instead of 900; an upgrade from 2,000 to 5,000 shows more than 5,000. **Cause:** `grant_monthly_credits` keyed each grant by invoice, and grants only expire, never replace each other. **Move:** key by billing period (`period_key`): each invoice grants owed minus what the period already holds, never below zero. Test through the real SQL with PGlite (`period-credits-sql.test.ts`).
## CI took 12 minutes and was red for things nobody needed
**Signal:** the `test` job ran 2,500 test files (9.5 min), and the editor-on-every-OS workflow failed on every push. **Cause:** every test counted the same. **Move:** CI and the release run only `npm run test:core`, the one list in `scripts/core-tests.mjs` (files, access, money, tenancy, source map, relay, host survival). A new test joins the core only if a break costs people work, money or access; the rest runs by hand (`npm run test:all`) and through `check:touched`. The editor-on-every-OS workflow is dispatch only.

## An App Store upgrade arrives as a renewal, not as PRODUCT_CHANGE
**Signal:** a store upgrade gave both plans in full. **Cause:** RevenueCat sends PRODUCT_CHANGE as information only. The effective change is a RENEWAL with the new product, dated before the old period ends. **Move:** an early renewal reuses the open store period and grants the difference (`grant_store_credits`). A downgrade arrives as a renewal at period end, in full.

## The whole editor stays on screen and answers nothing, with no error

**Signal:** clicks arrive (`clicks-unanswered` in `diagnostics.log`), nothing changes, one `editor-error` may come before. **Cause:** a `$derived` that keeps throwing. Svelte recomputes it in `is_dirty`, outside every `svelte:boundary`, and each flush stops there. An effect that throws once does no harm. **Move:** find the value from `editor-error` and guard it. `inspect/effect-isolation.mjs` keeps the rest alive; if the build stops with "Svelte changed", read `is_dirty` and `flush_queued_effects` in the new version before touching it.

### A box drawn over the single view lags behind the scroll, but its numbers say it is right

**Signal:** the selection sits on its element at rest and chases it during a fast scroll; `getBoundingClientRect` never shows it. **Cause:** the page scrolls on the compositor and the box waits for a message to the editor. Hiding or swapping it when a scroll starts always comes a frame late. **Move:** give the element `use:inPage` (`inspect/src/webview/in-page.ts`): the page draws a copy of it (`packages/source-map/src/page-marks.js`) with CSS anchor positioning, which follows page scroll, inner scrollers and sticky with no script, and the editor keeps the invisible original for the pointer. Its styles need `<svelte:options css="injected" />` to reach the page. After a scroll the anchored box reads stale until the next frame, so never correct its place in the frame of a scroll. Measure lag from screencast pixels, never from the DOM.

## A file with no importer is not dead until you know who unplugged it

**Signal:** a component or module nothing imports, found by an import graph. **Cause:** it may have been unplugged by accident in a larger change. **Move:** before deleting it, find the commit that removed its last importer (`git log -S<name> --oneline`) and read it. Delete only when that commit meant to retire it; otherwise reconnect it.
## The host scans the whole project every minute at rest
**Signal:** the host (`cli.cjs`) stays above 100% CPU with nobody touching the app. **Cause:** the 60 s signals scan listed routes and loaded every flow picture each round, about 2,900 existsSync, 1,800 stat and 580 readFile calls per minute. **Move:** count fs calls per minute at rest with a `--require` wrapper on fs and child_process (by caller) before guessing; a periodic scan keys its expensive part on git HEAD plus status and skips when nothing changed.

## An e2e click in the preview selects a container, or lands beside the element
**Signal:** the right bar shows only layout rows after `h1.click()`, on some OS cells and not others, and retries never recover. **Cause:** when Chromium gives the preview iframe its own process, Playwright adds the element's unscaled page box to the frame's origin and ignores the CSS scale. At 0.48 the click falls in empty space, and `force: true` hides it. The editor was right. **Move:** click and measure through `pageFrame` / `insideFrame` (`npx/test/aim.mjs`): it finds the real screen point, pans to it, and fails naming what is under the point. Never `force: true` or a raw `frameLocator` box in the preview.

## Single view shows a picture of the page and nothing answers
**Signal:** after a pan or zoom, Single shows the page but clicks do nothing, there is no iframe, and the canvas keeps the `moving` class. **Cause:** two `$state` views compared by identity. Svelte skips the proxy for a value read from a prop whose default is `null`, so `settledView = view` made a new proxy and `view !== settledView` stayed true. **Move:** values replaced whole and compared by identity are `$state.raw`.

## An edit of the page is refused or loses its place although the element is picked
**Signal:** typing in a chip or list item ends in "no position of the item given" and the old text comes back. Plain headings work. **Cause:** page messages name an element as `file:line:col` text, and the code compared it with a `Source` object, so the pick never matched. svelte-check said so, in a file nobody touched after. **Move:** compare with `sourceText(pick.source)`. Read the type errors of `App.svelte` before calling them noise.
## inspect has type errors, so check:touched counts them against a baseline
**Signal:** `npm run check:touched` reports errors in a file you did not break, or agents merge past it. **Cause:** inspect's svelte-check has about 200 old errors, so "no error in a touched file" can never hold. **Move:** `scripts/type-baseline.json` holds the error count per file; a touched file fails only when its count goes above that number. When you fix errors, lower the count in the baseline in the same commit. A timeout reads "TIMED OUT, not checked" and exits 2; a real failure exits 1.

## A message is sent and nothing happens, with no error shown
**Signal:** a button posts a `ToHost` or `ToView` message and the host or app does nothing; the console shows `handlers[kind] is not a function`. **Cause:** the handler maps are typed `{ [K in ToHost]: ... }`, but inspect's type errors sit in a baseline, so a missing row compiles in practice. `content-schedule` and `content-draft` had none from 2026-12-08 to 2026-12-22. **Move:** `inspect/src/message-handlers.test.ts` checks every enum member has a row; add the row, never a name to the list of exceptions.

## A skipped job skips every job after it, and the run still says success
Signal: a release run ends green in two minutes with e2e, marketplace, npm and release "skipped". A job without its own `if` gets `success()`, which is false when any ancestor was skipped, even through a job that passed.
Move: every job downstream of a skippable one says `!cancelled() && needs.<job>.result == 'success'`, held by `scripts/release-skips.test.ts`. A gate that waits for another run checks that the publishing job succeeded, not that the run did.

## A preview app's login or database is lost on restart, or an old one comes back
**Signal:** an app behind a `localStorage` or IndexedDB login asks again after every restart, or shows its own "Reload to update" card that reload never clears (`VersionError`). **Cause:** storage belongs to the origin, and the proxy took a random port each start: a new port is a new, empty origin, and a reused port hands one project another's database. **Move:** `preview-origin.ts` keeps one port per project path (`.feega-preview-origins.json` next to the account files), reserved so no other project gets it; a port taken by another program falls back for that run, with a log line, and the remembered one stays. Never clear storage to fix this: it deletes the person's own work.

## An RFC 8032 signature test fails on iOS with two equal-looking 64-byte values
**Signal:** the Ed25519 vector test passes through noble and fails through CryptoKit on the simulator: `("64 bytes") is not equal to ("64 bytes")`. **Cause:** CryptoKit signs Ed25519 with randomness, so its signature for the RFC 8032 message is valid but never the RFC bytes; noble and WebCrypto are deterministic. **Move:** compare signatures only where the signer is deterministic (host WebCrypto); through the port, check that the RFC public key verifies what `sign` makes and that it verifies the RFC signature. `mobile/src/seal/vector-suite.ts` does both.

## A worktree's render tests fail with "Could not resolve react/jsx-runtime"
**Signal:** `packages/figma-components` render and preview tests fail in a fresh worktree whose `node_modules` links to the main checkout. **Cause:** React is only a devDependency of that package and the main `node_modules` does not hold it. **Move:** install `react` and `react-dom` outside the repo and link them into `packages/figma-components/node_modules`; the tests build under `.render` and `.render-preview` in the package so resolution finds them.

## A reopened preview shows last session's page
**Signal:** after the preview got a stable address, a page we rewrite (bridge, stamped sources) can come back from the browser cache as a 304 on the old copy. **Cause:** the proxy passed the app's etag, last-modified and cache headers through on HTML whose body it changes, so a profile that now outlives the session revalidated and kept the old rewrite. **Move:** rewritten pages are `no-store` with no validators, and page loads drop conditional headers (`dev-proxy-cache.test.ts`). Scripts and styles keep their own caching.

## A preview restarted while opening stays dead behind the same address
**Signal:** with a stable preview address, frames of a project reopened while its server restarts never reach `data-ready` and clicks select nothing; the iframe `src` did not change. **Cause:** a frame reloads only when its `src` changes, and a restart on the same address changes nothing, so the frame stays bound to the dead proxy; the old proxy can also still hold the port when the new one claims it. **Move:** the stable range is 24100 to 24599, below the ephemeral ports and off Live Server's 5500; a remembered address outside it is ignored. Every server start bumps a generation that is part of every frame's key (pages, boards, components, single preview), and a restart waits for its own port to free before taking another. Tests: `canvas-shell-generation`, `board-canvas-generation`, `app-frame-generation`, `preview-origin-restart`.

## An Agent37 stop event is missing, late or dated in the future
**Signal:** a session books zero cost forever, or a quick stop and start leaves no `instance.stopped`; a stop event carries a time after the stop request. **Cause:** Agent37 events follow the billed minute: an interval rounds up to whole minutes from its start, a stop and a restart inside one minute leave one open interval, and a sleep undone by a wake before the minute ends disappears. **Move:** never wait for the closing event. `sessions()` closes the open interval of a stopped or sleeping instance at the billed minute after `slept_at`, or after the moment we first saw it stopped. `agent37-billing.test.ts` holds the recorded shapes.

## A reopened machine is free for its first minutes
**Signal:** a project reopened after a long session is charged nothing until the old minute count is passed. **Cause:** the charge id was `machine:<id>:<minute>`, the settle is idempotent, and `charged_minutes` was not reset when the row started a new session. **Move:** the id carries the second the session started, a reopen resets `charged_minutes`, and a stopped row is charged up to its stop (the last partial minute rounded up, as the provider bills it) for a day after it stops.

## The agent user can read the Agent37 wallet token
**Signal:** `env` inside any Agent37 machine lists `AGENT37_MANAGED_TOKEN`, with the proxy URLs for LLM, search and tools that bill our wallet. **Cause:** the platform injects it into every process, including the one the agent and the user's code run as. **Move:** create the instance with `env: { AGENT37_MANAGED_TOKEN: '' }`; the blank survives a stop and a start. The key of the account is not inside, and neither is anything in `/proc/1`.

## Bootstrap fails on Agent37 at `corepack enable`
**Signal:** a machine from `agent37-base` has no `/vercel`, no `sudo`, and `exec` runs as `node`. **Cause:** the Vercel image gives its user sudo and a writable `/vercel`; Agent37's does not. **Move:** build the base template with `exec` and `"user": "root"`: `mkdir -p /vercel && chown -R node:node /vercel`, `corepack enable`, then the host and adapter installs as `node`. Boot scripts then run as `node` without root.

## Two release workflows wait on each other until the job times out
Signal: a release run's `verify` job is cancelled at its timeout and the desktop draft never publishes, because the desktop waited for the whole extension run (which includes `verify`) while `verify` polled the desktop feed.
Move: a job waits only for the specific jobs it needs, never for a whole run; a check of another workflow's output runs at the end of the workflow that produces it, warning only. `verify-release.sh` has one polling budget below the job timeout. Held by `scripts/release-skips.test.ts`.

## The Figma import was only ever run on fixtures
Signal: a real file shows an empty review panel (Svelte `each_key_duplicate`) and icons missing from screens, while fixture suites are green.
Move: real Figma repeats names (many layers called Vector), values (two styles with one colour) and sends stroke-only vectors with the shape in `strokeGeometry`. Keyed lists in the review take distinct values, and `vectorOf` reads `strokeGeometry` when `fillGeometry` is empty. Held by `real-shapes.test.ts` and `FigmaImport.strip.dom.test.ts`.

## A Figma icon draws nothing, or lands beside where it should
Signal: an icon, a plus circle or a connector line is missing or shifted on a page, while the pixel mean against Figma's render stays under 1%.
Cause: a pixel mean hides small nodes. Three faults hid behind it: a paint with alpha fell to `currentColor` (white icons turned black on black), a line of zero thickness got a 24px box so turning it about its centre shifted it, and an svg under about 0.01px high is not drawn by Chrome at all.
Move: judge a screen node by node (every visible source node must have something drawn in its box), not by the mean. Keep a paint's hex and carry its alpha as opacity, and keep a zero side at 0.1px. Held by `real-icons.test.ts`.

## A cloud machine that runs but never shares, and a project page that loops
**Signal:** the machine and the app answer, the page waits on "opening the app", `feega.log` has no share line at all; later `/s/<sid>` bounces between the web app and the relay until the browser gives up. **Cause:** `npx/src/cli.ts` imported two enums named `HostMode`, the bundler renamed one, and `HostMode.Sandbox` became undefined: a sandbox host from 0.9.1 never called share. The loop: the database said live while the relay said closed, and each side redirected to the other. **Move:** one name per import in the bundle (`npx/src/cli-names.test.ts`); `/s/<sid>` shows a page instead of redirecting a second time within seconds (`loop.test.ts`); opening a running machine asks the relay first and gives a closed session a new one (`service.test.ts`, `relay-probe.test.ts`). A forgotten pin older than the deployed version is replaced (`host-package.test.ts`).

## The sandbox page shows paused, or an old failure, before it knows anything
**Signal:** every project open flashes "Paused", and a failure from days ago greets a new visit. **Cause:** the page drew from its empty first status, which reads as a stopped machine, and started only stopped machines. **Move:** nothing but the opening screen is drawn until the first status and the first open have settled; failed and deleted machines start on arrival; a failed start tries again by itself twice, never after a refusal, and the server refuses a fourth start of one project inside 15 minutes (`sandbox-view.test.ts`, `service.test.ts`).

## A swiped card comes back after leaving the app
Signal: the last swipe on the phone returns to the deck after locking the phone, opening the notification centre or the app switcher. Cause: the 4 s undo hold was cancelled on any app state other than active, including iOS inactive. Move: leaving the app sends the held decision at once, undo is given up. A decision the computer could not receive stays in `Pending` on the phone and is redelivered once the card is listed again. Held by `mobile/src/swipes/port.test.ts`.

## A repository holds a symlink into its own folder, and the app's server dies with ELOOP
**Signal:** the machine and the host run, the app's dev server crashes with `ELOOP: too many symbolic links, stat /vercel/app/packages/source-map/source-map/source-map/...`, the page keeps waiting. **Cause:** `packages/source-map/source-map -> ../../packages/source-map` was committed on 2026-11-25 by accident; the boot unpacks the repository with the link and a file scan follows it forever. Our start code creates no link. **Move:** the boot script drops every symlink whose target is its own folder or an ancestor right after unpacking, before any install (`bootstrap.test.ts`), and the page reads the real stage, so `starting` is no longer shown as `installing`.

## A machine held for unsaved work never stops
**Signal:** a machine stays on past four hours, or long after nobody works in it, while its work cannot be saved. **Cause:** idle, overdue, expired and capped stops require a save, a refused stop pushes the deadline five minutes on, and nothing ever ended the hold. **Move:** an hour after the stop was due, the stop is forced and tries the save once (`left-open.test.ts`, `StopCause.Forced`).

## Nothing a person does in the editor reaches the machine lease
**Signal:** the stop warning and `Stay` exist only on the sandbox page, which the browser leaves for the editor; `/api/cloud/sandbox/activity` has no caller. **Cause:** `activity-receiver.ts` was written for an editor embedded in the sandbox page and never wired when the page began redirecting to the relay origin. **Move:** the editor reports real use (press, key, wheel, touch) at most once a minute, the host adds edits, chat and agent work and tells the machine lease (`/api/v1/me/lease`, machine credential); a tab that is only open reports nothing; a minute before a stop the editor asks "Still there?" with one `Stay` click.

## Picking an app restarts the host on a share the old host closes
**Signal:** the host, restarted on the same sid after an app was picked, is refused with 410. **Cause:** a stopping host sends Close and the relay keeps a closed session closed for good (`relay.test.ts`, "stays closed when the host connects again"). Locally the Close did not land on five SIGTERM restarts against the current relay and the 2026-12-15 build, so the race is timing-dependent. **Move:** every host restart (`switchApp`, `reshare`) starts a new share session, stores its sid on the row, closes the old one; `/s/<old>` sends people to the live session of the same project (`successor.ts`). A project whose name is a folder with a `package.json` starts that app without asking.

## A project opens, its site is broken, and nothing says why
**Signal:** the machine and the share are live, the page throws "X non configurata", `.env` holds empty keys copied from `.env.example`. **Cause:** the probe reported the empty names only while the app was down, and the page entered the editor at once, so nobody was told. **Move:** the probe reports the empty names, the ones the host log names first, also while the app is up; the sandbox page holds the person on a keys alert (`keys-alert.ts`, one test per case) with a panel that saves through the existing `/api/v1/projects/<id>/env` and restarts the host, which reads the project's values again (`service.test.ts`). Values never reach the status: saved names are dropped and saved values are hidden from the output it carries.

## Boards, flows and agents never reach GitHub from Cloud
**Signal:** a board made in a machine is not seen by the autosave tick, reopening shows the project without it, the person is never warned. **Cause:** `.feega` sat in `GENERATED_DIRS`, which the tree script, the collector, the private copy and the unsaved count all read, so everything the host writes there was treated like `node_modules`. **Move:** `project-paths.ts` is the one table of what `.feega` holds: saved work against what stays on the machine; a name the table does not know is saved, and `project-paths.test.ts` scans the host source and fails on a new one. `kept-work.test.ts` runs the real scripts on a real repository.

## A refused save left no trace and the person was told nothing
**Signal:** a board only in the private copy; `cloud_saved_work` with `last_error` and `last_sha` null; GitHub never told us why. **Cause:** `saveWorkOut` returned the refusal without storing it (only the autosave tick stored one), the reaper stopped the machine before the autosave step of its own pass, and a read-only public repo opens fine without any installation. **Move:** every refusal is stored as `no-write`, `protected`, `moved`, `too-big` or `failed:<status>` (never the body) and logged as `sandbox_save_refused`; `saveOrCopy` runs an autosave tick with `Urgency.Now` first; the reaper autosaves before it stops; `saved-view.ts` has one row per code in plain words.

## The machine's own install counted as the person's work
**Signal:** `modified bun.lock` in the first autosave of a project, unsaved count above zero before any edit. **Cause:** the host installs with the manager it picks (bun in a repo with both bun.lock and package-lock.json) and rewrites the lock; the tick and the count read every changed file. **Move:** once the app is up, `machineMadeScript` records the hash of each file the start changed (`.feega-machine-made`, written once); `collectChanges` and `changesProbe` skip a file still at that hash and count it again when its content moves. `kept-work.test.ts` has the repository shape.

## A private copy was only a download and expired in 14 days
**Signal:** a board saved only in the private copy; the machine rebuilt; the board gone from the new machine, the copy deleted two weeks later. **Cause:** reopen read the autosave ref only; `cleanCopy` treated every copy the same. **Move:** `copyIsNewest` (`copy.ts`) says when the copy is the newest save; `startingFrom` then starts from the newest commit and `restoreScript` applies the copy file by file against the base it was made on (the repo's newer change wins when the copy did not touch the file, both are kept when it did); the copy never expires while it is the only copy. `copy-proof.test.ts` runs the whole sequence on real git.

## A secret filter in the machine matched nothing and saved the secret
**Signal:** `grep -lIE '-----BEGIN ...|ghp_...'` exits 2 and `|| true` hides it, the file with the token is in the private copy. **Cause:** a pattern that starts with dashes is read as an option. **Move:** pass it with `-e`; `private-wip.test.ts` runs the real script and lists the archive.

## Reopening a Cloud project removed the stopped machine and its chats
**Signal:** chats, attachments and caches gone after reopen, though the work was saved. **Cause:** `create` called `provider.remove` on the stopped row, and chats are machine-only by design. **Move:** `resumed` (`service.ts`) starts the stopped machine when the provider keeps its disk (`KEEPS_DISK`, Agent37 yes, Vercel no), the base is still the newest commit and the provider still has it; otherwise it falls back to remove and create from the autosave ref. Today's host is installed on the old disk. A stopped disk costs about 0.80 USD per 10 GB-month until the 7 day idle delete.

## Cloud reopens an old commit after the person pushed from their computer
**Signal:** the project in Cloud lacks commits pushed later; the stored `baseSha` never moves. **Cause:** the first autosave tick stores a `cloud_saved_work` row even with no change, and the open read `saved.baseSha ?? head` for good. The open also ignored the project's own branch and always read the default one. **Move:** `startPointOf` (`start-point.ts`) decides in `create`: no saved change means the newest commit; saved changes and a newer commit mean a three way merge onto the newest commit, committed on the autosave ref only; a file changed on both sides keeps both (`name.from-github.ext`) and the sentence reaches the status. Tests run on real git repositories (`testing/git-github.ts`).

## The keys dialog opened on words in a log while the site worked
**Signal:** a person dropped a .env, 7 of 9 keys saved, the site restarted and answered 200, and the full "this site needs its keys" dialog came back for the two keys left empty; the browser also stayed on `/s/<old sid>` showing "Host offline". **Cause:** the alert read missing-words ("not set", "required") anywhere in the log and treated every empty key as a stop; the page for a closed session of a Cloud project showed the read-only archive. **Move:** the dialog opens by itself only when the app's own answer is a 5xx or it is down and a line holds a missing-word and a name together; empty keys are a chip, never asked twice; a closed session of a Cloud project goes to the opening screen, which follows the live session. The stage file is read through the probe, never trusted after it was written once.

## A reopened machine read the last run as this start
**Signal:** a stopped Agent37 machine started again, the person was sent to `/s/<sid>` while the host was still starting and got "Host offline". **Cause:** the disk kept the last run's stage file, `feega.log` with its share line and the pid, and the row moved to starting before anything cleared them, so the first status read said ready. **Move:** a reopen wipes stage, log and pid right after the machine runs and before the row moves; ready counts only when the relay has the host of this session (`hostUp`); a running machine whose host is missing is reported as starting, and a member on an old `/s/` link goes to the opening screen, which starts the project by itself.


## A Next dev server hung forever under the OS temp dir, and the app stayed black
**Signal:** a Next project made by an e2e or a harness never compiled `/` (99% CPU, no answer) while the same copy under `~/Documents` answered in 3 s; the canvas frame stayed black. **Cause:** Next 15 dev inside `/private/var/folders/.../T`. Not the Feega preload, the next.config wrapper, the host flag or `.next`. **Move:** tests and harnesses keep their projects under the home directory (`SCRATCH_ROOT` in `desktop/test/new-project-host.mts`), never `tmpdir()`.

## A desktop e2e ran a stale host for hours
**Signal:** host fixes (`session.ts`, `ai-chat.ts`) change nothing in the e2e, a debug line never prints. **Cause:** the try-app takes the editor host and webview from its own `npx/dist`, not from `desktop/dist`; copying only `desktop/dist` leaves the old host. **Move:** after `node build.mjs` copy both `desktop/dist` and `npx/dist` into the try-app, and grep the built `cli.cjs` for the new code before believing a result.
## A resumed machine may not have the host tarball of the new template
**Signal:** the host package is `/vercel/*.tgz`, a machine made from an older template resumes, and `npm install` of the missing file fails or leaves the old host running. **Cause:** the tarball lives in the template image, and a stopped machine keeps the disk it had. **Move:** the upgrade script exits `HOST_FILE_MISSING` when the file is not there and the reopen rebuilds from the saved work on the current template instead of starting an old host.


## A new editor message is refused for every visitor until the gate and the view filter list it
**Signal:** a message the editor sends or the host broadcasts works in unit tests with fakes, and on a real machine the host never hears it, or the person never sees it (the lease `Active` and `Stay`, and the `StillThere` banner, 2026-12-23). **Cause:** a visitor's message passes `editGate` RULES and a host broadcast passes `VIEW_RULES`, and an unlisted kind is refused quietly; `view-filter.test.ts` was red on dev. **Move:** add the kind to both tables in the same change, run `inspect/src/host/share`, and prove a new signal with a real relay and a browser, not with a fake transport.

## An agent turn sat on "Working..." for twenty minutes with no spend
**Signal:** the chat shows "Working..." or "Running a command", the Gateway total stops moving, no event arrives, no error. **Cause:** `session.send` was awaited with no limit, so a silent agent (a command that never returns, a dead stream) held the turn forever. **Move:** `sendWatched` (`ai-chat.ts`) runs `stallGuard` (`stall-guard.ts`): 60 s without an event posts "Still working on: ...", 180 s restarts the session once in the same chat with the same prompt, a second silence ends in "Feega got stuck. Try again.". A tool still running gets 10 more minutes, a pending permission never counts. Test: `ai-chat-stall.test.ts` with a fake agent that goes silent.
## Agent37 sleeps a machine five minutes after the last command
**Signal:** a Cloud machine goes to `sleeping` while a person works in the editor, the row says `provider already stopped it`. **Cause:** work done through the relay moves no bytes on the instance URLs, so only commands count. Measured on a real machine: a command every minute keeps it awake, and it sleeps five to six minutes after the last one. **Move:** keep `AGENT37_IDLE_SECONDS` (half an hour) past the reaper's idle window, so the reaper decides, and short enough that Agent37 still sleeps a machine the reaper missed. Prove a lease change against one real machine with a real clock.

## check:touched says exit 0 and has failed tests
**Signal:** `AiPanel.menu.dom.test.ts` fails with `localStorage.clear is not a function`, or a pipe reports `exit 0` while a line says `FAILED`. **Cause:** Node's own web storage shadows the DOM one, and a pipe returns the exit code of its last command. **Move:** run it with `NODE_OPTIONS=--no-experimental-webstorage` and read the `FAILED` lines, never the exit code of a pipe.

## The reaper deleted a machine because no row knew it
**Signal:** a Cloud machine is gone from Agent37 with no `remove_*` record, or a `remove_orphan` record names a box that was a person's; the landing machine of 2026-12-23 vanished with its disk. **Cause:** a tagged box with no row was deleted at once (a row written late, a project re-created, an id changed), and any untagged box of the account older than an hour was removed as a leftover. **Move:** a box no row knows is only stopped after fifteen minutes, deleted only after a day, never when a project of its org carries its name or when it has no org tag, and a box without the Feega tag is never touched (`ORPHAN_DELETE_AFTER_MS`, `STRAY_RULES`). Deleting is the last step, never the first.

## A rebuild removed the old machine before it had a new one
**Signal:** a project reopened after a new commit comes back empty, or its machine is gone and `create` failed (instance limit, provider error): the disk with the work was deleted first. **Cause:** `create()` called `provider.remove` on the old machine, then created the new one under the same name. **Move:** the new machine gets the other name of the pair (`namesOf`), is created and bootstrapped, must answer `holdsWorkProbe`, and only then is the old one removed; any failure removes the new one and keeps the old disk and the old row name.

## A phone sheet inside the page view vanishes in the other modes
**Signal:** a sheet opened from the bottom bar shows over the page and not over Components or Data, so the test waits for it until timeout. **Cause:** `.view` is not rendered when the centre is a design system or a table, and sheets placed inside it go with it, though `PhoneFrame` is `position: fixed`. **Move:** render phone sheets next to `PhoneTop` and `PhoneNav`, outside any mode's section.

## A new page on oh.feega.app inherits the app's global CSS and a clash of names
**Signal:** a segmented control shows an outline you never drew, a heading ignores the font you set, a Svelte component throws `store_invalid_shape` (the `/pair` page, 2026-12-23). **Cause:** `src/app.css` styles `.seg`, `h1` and `h2` globally, and a prop called `state` collides with the `$state` rune. **Move:** give your own classes names `app.css` does not use, set `font-family: inherit` on headings, never call a prop `state`, and look at the page in a browser before the PR.

## A machine installed an old host from npm because the host package variable was unset
**Signal:** a Cloud site opens but never connects, `boot.log` shows `npm install` of `feega`, and the row says `host_version feega@0.6.6` (2026-12-23). **Cause:** without `SANDBOX_HOST_PACKAGE` the server fell back to the newest changelog heading, which was old, and that host waits for the site before sharing. **Move:** Agent37 does not open without an image tarball (`availabilityOf`), every start writes the package on the row, and a test runs the install step against a marker equal to the variable and expects no `npm`.

## A rebuild proved the new machine before it had booted, and every reopen failed
**Signal:** a project that already had a row fails to reopen with `failed_stage create`, no error in the logs, the new session stays open in `cloud_sandbox_sessions` and the old machine is the only one listed (2026-12-23, the owner's landing project). **Cause:** `create()` ran the work probe (`git rev-parse` in `/vercel/app`) right after `bootstrap()` launched the detached script, before the archive was fetched; it failed, the new machine was removed and the row failed. Tests passed because the fake provider answered the probe at once and the real proof had uploaded the sources by hand. **Move:** `create()` returns when the machine boots; the old machine is removed from the status path only when the new one is ready (`retireOld`), a failed boot puts the row back on the old name (`backToOld`), and every failure in `create()` is logged with its reason. A proof of a rebuild goes through the real open handler and a real fetch, never uploaded sources.

## A phone page that scrolls sideways passes the document check

Signal: a page is wider than the phone, yet document.scrollWidth equals the viewport, because an inner overflow auto panel scrolls instead. Move: audit every visible element for sideways scroll and for a right edge past the screen, on every page reachable from more and your project (inspect/test/phone-overflow.mts). Fixed widths (360px columns, 200px labels, nowrap button rows) are the usual cause.


## The phone sheet blinks or jumps on a tap
**Signal:** on the phone the sheet of an element vanishes for about 100 ms on every tap of a value, or slides up again after a touch on its grip, or jumps by a hundred px when a question appears. **Cause:** the sheet was hidden on pointer down, `animation: none` while dragging made the opening animation start over on release, and the question sat in the flow of the sheet. **Move:** run `scripts/cloud-journey/sheet-still.ts`: it reads the sheet at every frame through taps, edits and reloads, and fails if it hides, moves or mounts again. Nothing that comes and goes may take room in the sheet, and an opening animation is never switched off and on.

## The journey rig served an old build for a day
**Signal:** a journey fails on a defect that the merged code already fixed, and `.vercel/output` is older than the commit (2026-12-24). **Cause:** the rig reused any existing build output. **Move:** the build is stamped with the commit and a hash of the source diff and rebuilt when the stamp differs, the table starts with `served app <stamp>`, and a held port stops the run. Read the stamp before trusting a table.

## `pkill -f` with a pattern that names the script ended the shell that ran it
**Signal:** a command that stops a process by pattern returns nothing and the rest of the command line never runs (2026-12-24). **Move:** list the pids with `pgrep`, check the command of each, and kill by pid.

## A cancel test waited 30 ms and hung for 120 s on a slow runner
**Signal:** `builder.test.ts` "cancels during the install" times out at 120 s on windows and on a loaded mac, and blocks the desktop release job (2026-12-24). **Cause:** the test aborted after a fixed 30 ms sleep. When writing the files took longer, the abort came before the fake install attached its listener, which never fires for a signal already aborted, so the install never settled. The product was fine: a real `spawn` with an aborted signal fails at once. **Move:** a test waits for the event it needs (the install has started), never for a clock, and a fake that listens to a signal also settles when the signal is already aborted.

## A mark drawn from a check report stays where the element was
**Signal:** on the canvas a problem badge or an agent cursor sits off its element after the page grows, and zoom and pan do not bring it back (2026-12-25). **Cause:** the box comes from one measurement, made when the check ran. **Move:** follow the element with `cardRects` (`card-rects.svelte.ts`), which uses the page's own tracker and hears again after a reload. Never draw from a box kept in a report.

## A page behind another tab stays mounted, and hidden with visibility
**Signal:** coming back to the page tab reloads the page, or keeps it but the scroll is at the top. **Cause:** the canvas unmounted when `shown` left `PagesCanvas`; `display: none` on a parent keeps an iframe but resets its scroll. **Move:** keep it mounted (`canvasStowed`), hide it with `visibility: hidden`, and make its window key handlers and frames rest. Proof: `inspect/test/keep-pages-e2e.mts`.

## A component with long props opens as a snapshot, with a 431
**Signal:** focus shows the component without its props and `/__feega/mount` answers 431. **Cause:** the props travel in the query, and Node refuses headers over 16 KB; the module request carries the address twice, as path and referer. **Move:** long props go in the hash, which never reaches the server.

### In the panel harness with `DSF=2` a card's page sees half its iframe

**Signal:** `innerWidth` inside a canvas card is 720 while the iframe is 1440 wide, `innerHeight` is half the card, and the right half of the card paints white. **Cause:** the harness context with `deviceScaleFactor: 2` gives subframes a half-size viewport. **Move:** assert layout sizes with `DSF=1`; use `DSF=2` only for pictures that do not depend on the page viewport.

## A real-surface probe never reached the fake agent, and VS Code hung on a keychain prompt
**Signal:** the desktop probe answers "OpenCode is not signed in", or VS Code opens and `--remote-debugging-port` never answers (2026-12-25). **Cause:** the host puts the login shell PATH before the stub `opencode`, so the real binary ran; VS Code without `--use-mock-keychain --password-store=basic` waits on a macOS keychain window. **Move:** launch with `SHELL` empty so no login PATH is read, pick the provider in the menu, pass the mock keychain flags, and give the `gh` stub the dir of `node` at the end of PATH. The fake agent reads the last line of the prompt, so a pasted block (ending in its marker) needs its own turn.

## A worktree with a linked `node_modules` tests the packages of another copy
**Signal:** after a merge the type check says a property does not exist, and the package in this worktree has it (2026-12-26). **Cause:** `node_modules/@feega/*` are links relative to the copy that ran `npm install`, so a linked `node_modules` reads that copy's `packages/`. **Move:** give the worktree its own `node_modules` folder with one link per package, and point `@feega/*` and `feega-source-map` at its own `packages/`.

## A test dialog stayed on the owner's screen after the app was killed
**Signal:** `screencapture` or the window list shows nothing of yours, page scripts stop answering, `sample` shows `CFUserNotificationDisplayAlert` (2026-12-26). **Cause:** an `rfd` message dialog with no parent is a system alert owned by `UserNotificationCenter`; it blocks the main thread and outlives the process. **Move:** `set_parent` the window, so it is a sheet that dies with the app.

## The test app runs an old editor after a merge
**Signal:** a fixed bug or a new control is missing in a built Tauri app. **Cause:** `host/build.sh` bundles `npx/dist` as it is. **Move:** rebuild `inspect`, then `npx`, before building the app.

## A change to the webview rail does nothing in Electron
**Signal:** the rail, account panel or "+" menu behaves as before in the desktop app (2026-12-26). **Cause:** Electron sets `ownsRail`, draws its own rail in `desktop/src/renderer`, and reads the chat layout from `editor-settings.json`, not from `FEEGA_LAYOUT` alone. **Move:** change both rails; in a check, seed that file in a throwaway `--user-data-dir`.

## Killing `npm install` leaves its children writing
**Signal:** a cancelled build takes seconds to return, or files reappear in a removed folder. **Cause:** `spawn` with `signal` kills only `npm`; a child keeps the pipes and `close` waits for it. **Move:** spawn detached, signal the process group, and force it after a grace time.

## A text typed in the panel showed on the page and never reached the file, with no message
**Signal:** the page shows the new text in 100 ms, the file never changes, nothing says why (2026-12-26). **Cause:** three gaps in a row. The page preview (`previewEdit`) set `textContent`, dropping an inline icon and keeping no copy to restore. The writer read `{#if}` blocks of an element as data and refused. The refusal went to the chat's ask list, which is not mounted while the panel is open. **Move:** a preview keeps what it replaces, a refusal shows where the person is looking (`noticeLine`), and a sent text edit with no answer in 3 s goes back (`textAnswer`). Proof: `bridge-edit.test.ts`, `literal-text.test.ts`, `text-answer.test.ts`.
## A page opened through the relay stays half drawn and nothing answers a tap
**Signal:** a project page opens from the Cloud or a shared link, the text is there but windows are empty and buttons do nothing, and the network shows a few 503 among hundreds of 200. **Cause:** a dev server sends every module as its own request, a large site asks for more than 128 together, and the relay refused the ones above the cap. One refused module stops the whole page. **Move:** requests above the cap wait in line (`relay/src/queue.ts`). To reproduce it, put a real site behind `bootRelay` and `shareClient` with 200 ms of delay and open it over HTTP/2: HTTP/1 opens six at a time and hides the defect. Pass `projectRoot`, and never link `node_modules` from outside it, or the share guard refuses files for another reason.

## The phone opens a Cloud project again and again, a few seconds after it is ready
**Signal:** the loading screen comes back each time the editor is ready, one `mobile_session_codes` row every 4 s, the machine never stops (2026-12-26). **Cause:** the web view calls a frame "top" when its address equals the main page's. In Cloud the editor and the project's home are both `/` of the same host, and `/` was read as the login page on any allowed origin. Being ready also cleared the retry limit. **Move:** only the site's own origin can be a login page, and an editor that reopened less than a minute ago stops with a reason. The simulator hides it, since there editor and site have different ports. Proof: `recover.test.ts`.
## In the Tauri app a page never hot reloads, and works with `npx feega`
**Signal:** only the frame being edited shows a change, the dev server logs an hmr update, the page's socket stays pending (2026-12-27). **Cause:** the app's host runs in Bun. Its `node:http` drops, with no error, what is written to a socket after `upgrade`, and `fs.watch` names only the temporary file when a write ends with a rename. **Move:** relay sockets with `ws` (`socket-relay.ts`), never by piping; test host code in Bun too, as `dev-proxy-socket.test.ts` does, and reproduce with `host/build.sh`, not `npx/dist/cli.cjs`.

## A silent helper keeps the engine from exiting
**Signal:** on a Mac `npx feega` has stopped everything, the process is still there, `sample` shows the main thread in `exit` waiting for a worker thread in `read` (2026-12-27). **Cause:** `createReadStream` on a FIFO parks a thread of Node's file pool until the writer speaks; Node joins the pool at exit, and four silent helpers stop every file read. Bun does not wait, so the desktop app looked fine. **Move:** open a FIFO with `O_NONBLOCK` and read what is there (`pipe-lines.ts`). To reproduce it, put a fake `open` that does nothing first in `PATH`.

## A killed engine leaves the dev server when it is not Vite
**Signal:** after `kill -9` of the engine, or of the `npx` that started it, `npm run dev` keeps its port; a Vite project looks clean. **Cause:** only the Vite launcher watches its parent, and killing `npx` does not reach its child. **Move:** a group started by the engine gets `endWithEngine`, whose shell waits for the pipe to close and kills the group; the engine under npm watches its parent (`parent-gone.ts`).

## Nothing answers while macOS asks for a folder
**Signal:** first opening of a project in Documents, the window says "starting your site" or stays closed, no window answers, `sample` shows the main thread in `open` (2026-12-27). **Cause:** a synchronous file call in a protected folder blocks until the person answers, and the home screen read every recent project that way. **Move:** the first touch of a chosen folder goes through `folderAccess`, which lists it off the main thread; a recent folder is read with promises (`folder-repos.ts`). To reproduce it, leave the privacy settings alone: a FIFO in place of a file blocks the same way, or a `DYLD_INSERT_LIBRARIES` library that holds `open`.

## The engine of the Tauri app grows by the size of a body the page does not take
**Signal:** `feega-host` grows by hundreds of MB with little CPU while a page pauses or cancels a large video, and the same code in Node stays flat (2026-12-27). **Cause:** Bun 1.3.14 has these faults. The `node:http` client and `fetch` read a whole body even when nobody takes it. A response that waits for `drain` never hears that its page is gone. A request that was read to its end gives no `aborted`. An upload of 2 MB or more through its `node:http` client often hangs. `drain` can be missed, so a missed `drain` does not mean that the page is gone: that reading cut 1 body in 500. **Move:** ask the app with `askApp` and forward with `relayBody`; never `http.request(...).pipe(res)`. Import undici by its `lib/` path: Bun replaces the bare name with its own `fetch`. Measure a paused page as well as a cancelled one: a relay that only writes fixes the second and makes the first four times worse. Read `phys_footprint`, not RSS: macOS compresses the leak and RSS goes down while it grows.

## A site in the Tauri app says undici has no export, and works in a terminal
**Signal:** `Export named 'Dispatcher1Wrapper' not found in module 'undici'` in the site's log (2026-12-27). **Cause:** the site runs in the app's stand-in `node`, which is Bun, because no Node was found. Bun swaps `undici` for its own, a plugin may not override it, and the real undici 7 or 8 does not load in Bun. The login `PATH` was thrown away whole when a folder in it had a space (VS Code, JetBrains Toolbox) and with fish, which prints it with spaces. **Move:** look at the command of the `launch.mjs` process: `feega-host --preload` means no Node. Read the login `PATH` with `printenv PATH`, never `echo $PATH`.

## Something the browser remembers is gone after `npx feega` starts again
**Signal:** a text, a choice or a panel is kept in the desktop app and across a reload, and lost when the editor starts again (2026-12-27). **Cause:** each start takes a free port, `localStorage` belongs to the port, and the work record was sent only when the desktop bridge was there. **Move:** what must outlive the engine goes in `Stored`, in the project's private state; the chat text uses the record of the desktop app (`keep-draft.ts`, `withDraft`). A new `ToView` message also needs its row in `view-filter.ts`, or a shared viewer could see it.

## A chat stops after a restart and says nothing
**Signal:** the engine dies during an answer and the chat shows only the question (2026-12-27). **Cause:** only the runs of the background supervisor were surveyed; an agent that ends with the editor left no trace. **Move:** a busy chat is saved with `working`, and `reattach` marks each one that no live or finished run claims. A new way to stop a turn goes through `idle(chat)`, which saves, or the next start calls it interrupted. To reproduce it, kill the engine and the supervisor: with the engine alone the answer goes on by design.

## The Mac app updates once and never again
**Signal:** "The update failed. Try again later." on a Mac that already updated once, and `ENOTDIR` on `app.asar` (2026-12-27). **Cause:** Electron's `fs` shows an `.asar` file as a folder, so `rmSync` cannot delete an app, and the update keeps the previous one in `updates/old`. Plain Node does not do this, so ordinary tests stay green. **Move:** delete an app with `removeTree` in `darwin-io.ts`, and test the updater with Electron's own binary. The fault is in the installed app: those Macs need the `.dmg` or the install command once, or a run of the 0.11 extension or `npx feega`, which removes the old copy (`dropLeftApp`).

## A login shell with a time limit runs past it
**Signal:** `execFile('/bin/zsh', ['-ilc', ...], { timeout })` returns when the shell ends by itself, not at the limit, and the desktop app waits with it (2026-12-27). **Cause:** an interactive shell ignores `SIGTERM`, which is what `timeout` sends. **Move:** pass `killSignal: 'SIGKILL'`.

### Mac release fails with "couldn't eject disk: Resource busy"

**Signal:** `mac-tauri / build` ends in `bundle_dmg.sh` with `hdiutil: couldn't eject "disk4" - Resource busy`, after the app was signed and notarised. **Cause:** the runner still holds the mounted image; it is not the app. **Move:** `gh run rerun <id> --failed` keeps the other builds. `experiments/tauri/release/build.sh` now bundles a second time by itself; cargo output is kept, so the retry only bundles again.

### A homepage mockup is an empty window

**Signal:** a black window with only the three dots, and `Cannot read properties of undefined` in the console, while deploy and CI are green. **Cause:** the landing draws the real editor components from `inspect/`, and one of them gained a required prop. **Move:** compare the props in `landing/src/lib/site/home-v3/real/AppShell.svelte` with the component. `landing/e2e/home-windows.spec.ts` opens the built page before every landing deploy.

**Signal:** chat and sidebar are drawn but the right side of every window is empty, with no error. **Cause:** the new required prop is a boolean and `undefined` hides the page. **Move:** same comparison; the spec now also checks the page is visible.

## The Mac freezes at boot on "(dirhelper) Doing boot task"

**Signal:** `launchd.log` stops on dirhelper; `/private/var/folders/*/*/T` holds tens of thousands of `feega-test-home-*`, `ai-chat-*`, `feega-remote-*` and `tmp.*` folders of ~665 MB. **Cause:** the Vitest setup made one home per test file and tests `mkdtemp` without removing; agents ran `HOME=$(mktemp -d) node cli.cjs` with no cleanup, and an empty HOME reinstalls the ACP adapters (456 MB) and the npm cache (207 MB) every run. **Move:** the setup now puts `TMPDIR` inside the test home and removes it in `afterAll`, sweeping homes older than 24 h. For a clean HOME by hand: `H=$(mktemp -d); trap 'rm -rf "$H"' EXIT` and keep `XDG_CACHE_HOME="$HOME/.cache"` so adapters are reused.

## A menu covers the sidebar and is taller than its content

**Signal:** rail menus open at x=0, stretched to `max-height`. **Cause:** a shared `.fmenu` rule
positions every menu (`position`, `bottom`, `left`) and outranks each component's own `top`/`left`.
**Move:** placement belongs to the anchor selector (`.fm-anchor > .fmenu`), never to the shared class.

## Cloud journey: machines say "Could not resolve host" on a trycloudflare URL

**Signal:** the tunnels printed their URLs and registered, but the names answer NXDOMAIN, even on
1.1.1.1. **Cause:** a quick tunnel can come up without its DNS record. **Move:** `tunnels-down.ts`,
`tunnels-up.ts`, and check the app answers through the public URL before opening any machine.

## A saved tree does not prove a stopped disk is stored

**Signal:** `holderOf` says held, yet the disk has `.env`, chats or an edit autosave never saw.
**Cause:** the record only moves when autosave looks, and it never carries secrets or chats.
**Move:** never delete a machine that keeps its disk without reading the disk itself.

## A machine kept for safety is lost if the next rebuild reuses its name

**Signal:** `keep_old` is logged, and the old disk is gone after the next template switch.
**Cause:** the successor name was cleared before creating, whatever it held.
**Move:** only reuse a name that is free or whose disk was read in full (`taken`).

## Cloud journey: a seeded 0.9.1 chat is never listed

**Signal:** the chat is in `state.json` yet History shows only "New chat", or the chat window says
it stopped working. **Cause:** 0.9.1 lists chats per teammate (`slug`), a user item needs
`context: null`, and a locally run `npx feega@0.9.1` updates itself. **Move:** seed
`slug: 'designer'`, and prove it on screen with `FEEGA_NO_UPDATE=1` before opening a machine.

## A phone web export from a worktree with symlinked node_modules bundles another worktree

Signal: the export shows screens without your changes; grep of the bundle misses your strings.
Move: give the worktree its own copy (`cp -cR <target> mobile/node_modules`, APFS clone) and export with `--clear`.

## Claude through the gateway was billed for output only

Signal: a Claude hold settles far below the gateway's `cost`. The gateway streams zero input usage
in `message_start` and the real one in `message_delta`, unlike Anthropic. Move: meter against a
captured stream of the upstream in use, and compare settled millicredits with its reported cost.

## The editor opens, then shows "This screen did not load"

**Signal:** the page appears before the machine, then panel pieces answer 404 once it connects.
**Cause:** the relay served the panel of one version and the machine holds the pieces of another.
**Move:** release both from one commit, and keep the relay serving pieces the machine lacks.

## A message written while the project opens vanishes when it connects

**Signal:** two starts in the socket trace (the chat panel picks an agent, the window opens its
own chat), and the empty chat covers the one with the message. Unit tests are green. **Move:**
trace `chat`, `request` and `slug` on the socket in the trial, and let one owner start the chat.

## The editor appears seconds after its address exists

**Signal:** the server steps before the address take milliseconds, the page still shows it at
four or five seconds, always the same number. **Move:** look at how often the page asks before
looking at the server.

## The editor is covered by "You are not connected" while the project opens

**Signal:** every trial passes, but a picture taken three seconds after the editor appears shows the
notice over everything and the message still in the field. **Move:** in a trial check what covers
the screen during the whole wait, not only at the start and at the end.

## Works in tests, does nothing in the app: agent runs go through the supervisor

Signal: a new `AgentDeps` callback or `AgentSession` method works with `openAcpAgent` and never
shows up in the app. `keepRunning` is `always` by default, so sessions are the proxy in
`agent-runs/detached/client.ts`. Move: carry it over `wire.ts`, `supervisor.ts` and `client.ts`,
and test it in `client.test.ts`.

## A webview component looks right in its test and broken in the app: global class names

Signal: rows centred, a bar with no width, only in the running app. `ChatFooter.svelte` declares
`:global(.meter)`, which hit a new `.meter` elsewhere. Move: search `:global(.name)` before using a
short class name, and look at the component in the built app.

## The main chat opens a chat that a panel already shows

**Signal:** after a reload the main column shows a chat that was in a side panel, and that panel is gone. **Cause:** `AiPanel` and `chat-dock` each pick the latest free chat on their own, before `ChatPanels` mounts and claims its chats; saved prefs can also arrive after the pick. **Move:** claim panel chats in `App.svelte` at init with `openChats.hold`, and let the main chat step aside in `restore`. `inspect/test/new-chat-beside-e2e.mts` covers both load orders.

## Two docked chats touch and the gap shows up on the other side

**Signal:** the second docked chat sits 14px off, after a reload or after docking the main chat. **Cause:** `getBoundingClientRect` includes the running `settle` animation, and `ResizeObserver` does not fire when a transform ends, so the wrong place stays. **Move:** measure layout with `offsetLeft`, never a box that may be mid animation.
