# Use cases

108 cases: 60 ok, 39 gap, 9 unknown. The same data is in [map.json](map.json).

- **ok** means a test, a journey or a trace of the code. Journeys were not run for this map, and no record of their last results is in the repo. Where a journey is the only proof, the verdict rests on what it checks.
- Files with no folder are in `src/lib/server/cloud-sandbox/`. Lines are those of dev at `a6e82bfdd6`.
- "Proven" on a gap means a throwaway test reproduced it. "Traced" means it was read in the code and not run.

## Before opening

### B01 Team without a plan

**ok** · web, phone web, app

- Expected: Refused, told what Cloud is, a way to buy.
- Actual: needs_plan. Web shows the offer, the app opens the paywall.
- Code: `abuse.ts:50`, `src/lib/cloud/client/sandbox-view.ts:124`, `mobile/src/cloud/open.ts:116`
- Covered by: service.test.ts: is refused for a free team during the free Cloud period; mobile open.test.ts: sends a team with no plan to the paywall; journey 15

### B02 Paid team with no credits left, on the web

**ok** · web, phone web

- Expected: Refused, a way to buy credits.
- Actual: out_of_credits with a buy button.
- Code: `abuse.ts:49`, `src/lib/cloud/client/sandbox-view.ts:123`
- Covered by: abuse.test.ts: says the credits are used up; sandbox-view.test.ts: tells a Pro team without credits so

### B03 Paid team with no credits left, in the app

**gap, wrong words, traced** · app

- Expected: Plain words and a way to buy credits.
- Actual: No sentence for out_of_credits, so it says "Not available right now (out of_credits).".
- Code: `mobile/src/cloud/open.ts:60`, `mobile/src/cloud/open.ts:123`
- Covered by: nothing

### B04 Viewer opens a project

**ok** · web, phone web

- Expected: Goes in read only when it runs, is told to ask when it sleeps.
- Actual: Goes in when it runs. When it sleeps the page says "Host offline. Read only.".
- Code: `src/lib/cloud/client/sandbox-view.ts:75`, `src/lib/server/cloud/visit.ts:103`
- Covered by: handlers.test.ts: refuses a viewer, who cannot edit; sandbox-view.test.ts: leaves a machine alone for someone who is not a member

### B05 Email not confirmed, account under a day old, or paused for review

**ok** · web, phone web, app

- Expected: Refused with the reason.
- Actual: Each has its own refusal and sentence. The day rule is skipped on a paid plan.
- Code: `abuse.ts:51`, `abuse.ts:53`, `abuse.ts:57`
- Covered by: service-abuse.test.ts: refuses an unconfirmed email; service-abuse.test.ts: refuses a new free account; service-abuse.test.ts: refuses a paused user

### B06 Hours of the day used up

**ok** · web, phone web, app

- Expected: Refused once the hours awake pass the allowance.
- Actual: Counts minutes awake, not asleep.
- Production: main still counts the hours asleep. The fix is on dev only (ccd98e91e3).
- Code: `abuse.ts:28`
- Covered by: abuse.test.ts: counts the minutes the machine ran, not the time between its first start and its last stop

### B07 Hours and dollar limits on a machine first made more than a day ago

**gap, wrong charge or false limit, proven** · web, phone web, app

- Expected: The hours and cost of today count.
- Actual: A reused machine has one session record. After a stop its start goes back to the first boot ever, so the daily dollar cap and, after 28 hours, the daily hours skip it. The team can pass the daily limits.
- Code: `agent37-provider.ts:351`, `caps.ts:21`, `service.ts:181`
- Covered by: none for a machine older than a day

### B08 Another project of mine is running and nobody else is in it

**ok** · web, phone web, app

- Expected: It is saved and paused, and I am told.
- Actual: Saved and paused. The web says which one. The app does not say it.
- Code: `service.ts:590`, `src/lib/cloud/client/sandbox-view.ts:221`
- Covered by: service-abuse.test.ts: stops the sandbox nobody else is in to open the next one; handlers.test.ts: names the project it paused

### B09 Another project of mine is running and others joined it once

**gap, wrong words, traced** · web, phone web

- Expected: Asked first, only if someone is in it now.
- Actual: Everybody who ever joined counts as inside, even when they left. The page says it "is running with other people in it".
- Code: `shares-db.ts:36`, `src/lib/cloud/client/sandbox-view.ts:217`
- Covered by: service-abuse.test.ts: refuses and names the sandbox when someone else is in it

### B10 The same, in the app

**gap, person stuck, traced** · app

- Expected: A button to stop the other one.
- Actual: Says "Stop one first" and gives no way to do it. The answer names the other project, the app drops it.
- Code: `mobile/src/cloud/open.ts:73`, `handlers.ts:71`
- Covered by: nothing

### B11 A teammate opens a project I opened first

**gap, wrong charge or false limit, traced** · web, phone web, app

- Expected: It counts on the person using it.
- Actual: The machine counts for whoever created the row, for ever. My limit fills with the work of others.
- Code: `abuse.ts:32`, `service.ts:501`, `ledger-db.ts:370`
- Covered by: none

### B12 Team dollar cap reached

**ok** · web, phone web, app

- Expected: Refused with the reason.
- Actual: cap_daily or cap_monthly, with a sentence on both sides.
- Code: `service.ts:659`, `src/lib/cloud/client/sandbox-view.ts:128`
- Covered by: service.test.ts: is refused over the daily cap, with no provider call; journey 12

### B13 Team that opened many projects over time

**gap, wrong charge or false limit, proven** · web, phone web, app

- Expected: Only disks that exist count.
- Actual: Every project ever opened adds 10 GB, 0.80 USD a month, to the monthly cap, also after its machine was deleted. With a cap of 20 USD the 25th project locks the team, with 3 USD the 4th.
- Code: `agent37-provider.ts:334`, `ledger-db.ts:363`, `caps.ts:26`, `reaper.ts:334`
- Covered by: caps.test.ts: counts snapshot storage in the spend (one machine only)

### B14 The total free spend of Feega is reached

**gap, wrong charge or false limit, traced** · web, phone web, app

- Expected: Free use stops, teams that pay go on.
- Actual: Spend of paying teams is left out of the count, but the stop applies to everyone, them too.
- Code: `service.ts:655`, `reaper.ts:207`, `src/lib/server/spend/global-cap.ts:30`
- Covered by: service.test.ts: is refused with Cloud full when the global cap is reached; global-gate.test.ts: does not count against the caps what a team with purchased credits spends

### B15 Cloud switched off, team not allowed, or not configured

**gap, wrong words, traced** · web, phone web

- Expected: Told that Cloud is off.
- Actual: The page answers 404 "Project not found". The right sentence exists and is never reached.
- Code: `src/routes/app/sandbox/[project]/+page.server.ts:25`, `src/lib/cloud/client/sandbox-view.ts:126`
- Covered by: service.test.ts: is refused while the kill switch is on (server only)

### B16 GitHub not linked

**ok** · web, phone web, app

- Expected: Asked to connect, then back to the project.
- Actual: Web has the button and comes back. The app says to do it on the web.
- Code: `handlers.ts:85`, `src/lib/cloud/client/sandbox-view.ts:114`, `mobile/src/cloud/open.ts:79`
- Covered by: handlers.test.ts: needs GitHub connected to read the repo

### B17 Person in two teams opens a project of the other team

**gap, person stuck, traced** · web, phone web, app

- Expected: Uses the GitHub of the project's team.
- Actual: Role and GitHub come from the team in the cookie, or the first one. In the app there is no cookie, so always the first. The project then has no GitHub or no commit, or is refused by role.
- Code: `src/lib/server/cloud-vm/call.ts:91`, `src/lib/server/cloud-vm/call.ts:136`, `src/lib/server/tenancy/context.ts:18`, `src/lib/server/cli-auth.ts:201`
- Covered by: none

### B18 Feega may read the repo but not write to it

**ok** · web, phone web, app

- Expected: Opens and says saves need permission.
- Actual: Opens. The opening page has the red bar with the button.
- Code: `handlers.ts:99`, `src/lib/cloud/client/saved-view.ts:49`
- Covered by: write-check.test.ts: stores no-write for an organisation without an installation; handlers.test.ts: says it before any work

### B19 GitHub does not answer on a first open

**gap, wrong words, traced** · web, phone web, app

- Expected: Told GitHub is not answering, can try again.
- Actual: Read as "This project has no commit to open yet." with no try again.
- Code: `github-facts.ts:12`, `service.ts:666`, `src/lib/cloud/client/sandbox-view.ts:136`
- Covered by: service.test.ts: needs a commit to clone

### B20 Private repo, public repo, name with uppercase

**ok** · web, phone web, app

- Expected: Opens.
- Actual: Opens. The name is lowered before use.
- Code: `service.ts:547`
- Covered by: service.test.ts: opens, fetching the lowercase name; journey 14

### B21 Repo with no app that can start, or several apps

**ok** · web, phone web

- Expected: Told so, can pick the app or open the editor anyway.
- Actual: NoApp view with the list or the reason.
- Code: `src/lib/cloud/client/sandbox-view.ts:171`, `src/routes/app/sandbox/[project]/+page.svelte:269`
- Covered by: service.test.ts: is ready-no-app, not live; handlers.test.ts: restarts the host of the running sandbox on the chosen app

### B22 Several apps or missing keys, in the app

**unknown** · app

- Expected: The same choice as on the web.
- Actual: The app goes in as soon as the machine runs and ignores what status says about the site. What the editor then shows was not checked.
- Code: `mobile/src/cloud/open.ts:217`
- Covered by: none

### B23 Site needs keys that are missing

**ok** · web, phone web

- Expected: Asked for the keys by name.
- Actual: Dialog or chip with the names.
- Code: `src/routes/app/sandbox/[project]/+page.svelte:96`
- Covered by: keys-alert.test.ts; journey 13

### B24 A saved key cannot be read

**ok** · web, phone web, app

- Expected: Refused, names the key.
- Actual: env_unreadable with the name. No machine is made.
- Code: `service.ts:914`
- Covered by: service-env.test.ts: refuse the boot and name the variable

### B25 Payment failed or more editors than seats

**gap, wrong words, traced** · web, phone web, app

- Expected: Told why and where to fix it.
- Actual: The server sends the sentence, both screens drop it and say "This request was refused.".
- Code: `edit-gate.ts:9`, `src/lib/cloud/client/sandbox-view.ts:144`, `mobile/src/cloud/open.ts:88`
- Covered by: none

## Opening

### O01 First open on the web

**ok** · web, phone web

- Expected: Steps, then the editor.
- Actual: creating, installing, starting, running, then the editor.
- Code: `service.ts:496`, `service.ts:981`
- Covered by: service.test.ts: moves installing to running when the bootstrap says ready; journeys 1 and 19

### O02 First open in the app

**gap, person stuck, traced** · app

- Expected: Waits as long as the install really takes.
- Actual: After 180 s the app stops the machine, also a healthy one still installing.
- Code: `mobile/src/cloud/open.ts:5`, `mobile/src/cloud/open.ts:250`
- Covered by: mobile open.test.ts: stops the machine and says so when it is not on within the time limit; journey 16 (short install)

### O03 Reaper runs while the project is being opened

**gap, person stuck, proven** · web, phone web, app

- Expected: The open goes on.
- Actual: The reaper reads the machine as missing or stopped and closes the row. The new machine runs with no owner until the next pass. The web opens again by itself, the app waits until its 180 s limit.
- Code: `reaper.ts:53`, `service.ts:500`, `mobile/src/cloud/open.ts:55`
- Covered by: none

### O04 Machine stopped while it is still fetching the repo

**gap, loses work, proven** · web, phone web, app

- Expected: Nothing to save, nothing changed.
- Actual: The save reads an empty folder as "everything deleted". It moves the saved work to an empty tree and pushes a feega/ branch with every file deleted. The next open starts from no files. Reached by Try again after 90 s, by the app at 180 s, by a swap.
- Code: `handlers.ts:215`, `bootstrap.ts:478`, `collect.ts:89`, `backstop.ts:58`, `src/routes/app/sandbox/[project]/+page.svelte:287`
- Covered by: bootstrap.test.ts: cannot tell without a baseline, so it protects the work (this is what triggers the save)

### O05 Open again after such a stop

**gap, person stuck, proven** · web, phone web, app

- Expected: The repo is fetched again.
- Actual: The half-made disk is resumed as it is. Nothing fetches the repo, on this and every later open, until GitHub has a new commit.
- Code: `service.ts:384`, `service.ts:451`, `bootstrap.ts:188`
- Covered by: none

### O06 Reopen a stopped project

**ok** · web, phone web, app

- Expected: Same files, quicker.
- Actual: The same disk wakes and the host restarts on a new share.
- Code: `service.ts:451`
- Covered by: service.test.ts: never reuses the old share; journeys 4 and 19

### O07 Open while it runs, also in the last minute

**ok** · web, phone web, app

- Expected: Goes in, time is added.
- Actual: The lease is extended first, then the page enters.
- Production: main joins without adding time.
- Code: `service.ts:596`
- Covered by: service.test.ts: an open inside the stop warning keeps the machine; arrival.dom.test.ts: when the machine is about to stop; journey 18

### O08 Open while it is stopping

**ok** · web, phone web, app

- Expected: Says it saves, then opens by itself.
- Actual: Waits for stopped, then opens.
- Code: `src/lib/cloud/client/sandbox-open.ts:41`, `mobile/src/cloud/open.ts:223`
- Covered by: arrival.dom.test.ts: while the last machine is stopping; mobile open.test.ts: waits while the last machine is stopping; journey 20

### O09 A boot fails with a short reason

**ok** · web, phone web, app

- Expected: Words and try again.
- Actual: Failed with stage and reason, one automatic retry, then a button. After three in 15 min it says to wait.
- Code: `service.ts:288`, `src/lib/cloud/client/sandbox-open.ts:3`
- Covered by: service.test.ts: tells the page why the boot failed; service.test.ts: is refused after three starts; journey 10

### O10 A boot fails with a long reason

**gap, wrong words, traced** · web, phone web, app

- Expected: The reason is shown at once.
- Actual: failed_stage takes 60 characters, the code writes up to 300. The database refuses, status answers 500, the page keeps the old step. About 90 s after the start a second failure with a short text gets in and the real reason is lost.
- Code: `supabase/migrations/20261205120000_cloud_sandboxes.sql:17`, `service.ts:987`, `bootstrap.ts:68`
- Covered by: none. The tests use a database without this limit

### O11 The boot stops making progress

**ok** · web, phone web, app

- Expected: Said within two minutes, try again works.
- Actual: Failed after 90 s of silence, then rebuilt.
- Production: main has no stall check, it waits 15 minutes.
- Code: `service.ts:971`
- Covered by: service.test.ts: fails after the stall time with plain words; service.test.ts: lets the next open rebuild a stalled project

### O12 Server deployed in the middle of an open

**ok** · web, phone web, app

- Expected: Goes on by itself.
- Actual: The boot is launched once more, or fails as stalled and is retried.
- Production: main waits 15 minutes.
- Code: `service.ts:955`
- Covered by: service.test.ts: fails a boot whose machine cannot be asked at all, the open that died halfway; journey 11

### O13 Provider has no room, on the web

**ok** · web, phone web

- Expected: Told so, work safe.
- Actual: no_machines with a sentence. No button to try again.
- Code: `service.ts:563`, `src/lib/cloud/client/sandbox-view.ts:130`
- Covered by: service.test.ts: refuses in plain words, leaves the project failed and not stuck, and keeps the old disk

### O14 Provider has no room, in the app

**gap, wrong words, traced** · app

- Expected: The same words.
- Actual: No sentence for no_machines, so it says "Not available right now (no machines).".
- Code: `mobile/src/cloud/open.ts:60`
- Covered by: nothing

### O15 Provider down or very slow

**unknown** · web, phone web, app

- Expected: Told it is not answering, nothing is lost.
- Actual: Each call is cut at 90 s. An open fails with "That did not work." A running project keeps its last known state. The whole path with a provider that is down was never run.
- Code: `limits.ts:22`, `src/lib/cloud/client/sandbox-view.ts:145`
- Covered by: timed-http.test.ts; service.test.ts: keeps the old machine and its disk when the new one cannot be created

### O16 Slow network

**ok** · web, phone web, app

- Expected: Waits, does not start twice.
- Actual: The app gives each call 10 s and asks again. The second ask finds the machine busy and watches it.
- Code: `mobile/src/cloud/open.ts:7`, `service.ts:638`
- Covered by: mobile open.test.ts: counts as a failed try after the limit of one call; service.test.ts: is idempotent: two opens at once create the sandbox once

### O17 Two devices of the same person

**ok** · web, phone web, app

- Expected: Same machine, stays up while one is in use.
- Actual: Same machine, same share.
- Code: `service.ts:632`
- Covered by: journey 7

### O18 Two people open at the same moment

**ok** · web, phone web, app

- Expected: One machine.
- Actual: The row is taken once, the other one waits and follows.
- Code: `ledger-db.ts:259`
- Covered by: service.test.ts: creates once when two members click at the same time

### O19 The project is open on a computer

**ok** · web, phone web, app

- Expected: Goes into that session.
- Actual: Joined when the relay answers for a host.
- Production: main joins any share seen in the last 3 minutes, also one with nobody behind it.
- Code: `service.ts:641`, `shares-db.ts:21`
- Covered by: shares-db.test.ts: finds the live one that answers; arrival.dom.test.ts: when the project is shared from a computer; journey 22

### O20 Machine dead at the provider, row still says running

**gap, person stuck, traced** · web, phone web, app

- Expected: Wakes at once.
- Actual: If somebody used it in the last minute no provider call is made, open answers running, status says starting. It waits for the next reaper pass, up to 3 min.
- Production: up to 5 min on main.
- Code: `service.ts:596`, `lease.ts:26`, `service.ts:1086`
- Covered by: service.test.ts: an open after the provider stopped the machine wakes it (only when the last use is over a minute old)

### O21 Machine on, host process dead

**gap, person stuck, traced** · web, phone web, app

- Expected: The host is started again.
- Actual: Status says starting, nothing restarts it. The web offers try again after 90 s (stop, then open). The app gives up at 180 s and stops it. Else the idle stop ends it.
- Code: `service.ts:943`, `service.ts:1086`
- Covered by: none for a host that dies after it was live

### O22 The relay closed the session, the machine still runs

**ok** · web, phone web, app

- Expected: New session, same machine.
- Actual: New share, host restarted. Agents running on it are cut.
- Code: `service.ts:603`
- Covered by: service.test.ts: gets a new share session on opening; sandbox-view.test.ts: checks a %s machine for a member

### O23 The relay does not answer at all

**unknown** · web, phone web, app

- Expected: Told the connection service is down.
- Actual: Counts as host up and not closed, so the page goes in and meets whatever the browser shows.
- Code: `src/lib/server/cloud/relay-probe.ts:53`, `shares-db.ts:75`
- Covered by: shares-db.test.ts: finds none when no relay answers in time

### O24 New commits on GitHub since last time

**ok** · web, phone web, app

- Expected: New files and my edits both there.
- Actual: Merged on the same disk, or rebuilt from the merged work.
- Code: `service.ts:423`, `start-point.ts:33`
- Covered by: update-in-place.test.ts; start-point.test.ts; journey 5

### O25 New machine image since last time, work saved

**ok** · web, phone web, app

- Expected: New machine, same work.
- Actual: Rebuilt from the saved work, the old one removed after.
- Code: `service.ts:223`, `service.ts:319`
- Covered by: service.test.ts: removes the old machine once the new one is ready and holds the work; journey 6

### O26 New machine image or failed wake, and the last save had failed

**gap, loses work, proven** · web, phone web, app

- Expected: The old disk is kept until the work is safe.
- Actual: The old machine is removed as soon as the new one has a git folder, which every booted machine has. The only copy goes with it.
- Code: `service.ts:319`, `bootstrap.ts:472`, `reaper.ts:245`
- Covered by: service.test.ts: keeps the old machine when the new one is ready but does not hold the work (only checks the git folder)

### O27 Not signed in

**ok** · web, phone web

- Expected: Signs in, then lands on the project.
- Actual: Return path kept for ten minutes.
- Code: `src/routes/app/sandbox/[project]/+page.server.ts:17`, `src/routes/s/[id]/+page.server.ts:72`
- Covered by: return-path.test.ts

### O28 Project deleted, bad link, or not mine

**ok** · web, phone web, app

- Expected: Says so, way back.
- Actual: Own sentence, link to the projects.
- Code: `src/lib/cloud/client/sandbox-view.ts:116`, `src/routes/app/sandbox/[project]/+page.server.ts:20`
- Covered by: handlers.test.ts: answers 404 for a project the caller cannot see

### O29 Two screens poll the same failing boot

**unknown** · web, phone web, app

- Expected: One failure, one retry.
- Actual: Both can run fail(). A late one can stop the machine the retry just made, since names alternate between two. Not reproduced.
- Code: `service.ts:314`, `service.ts:157`
- Covered by: none

### O30 Third rebuild of a project within the provider key window

**unknown** · web, phone web, app

- Expected: A new machine.
- Actual: The Idempotency-Key is the machine name, and names repeat every second rebuild. If the provider remembers the key it may answer with the deleted machine.
- Code: `agent37-provider.ts:245`
- Covered by: agent37-provider.test.ts checks the header only

### O31 Person leaves the opening screen

**ok** · web, phone web, app

- Expected: The machine goes on, then sleeps if nobody comes.
- Actual: Goes on, stopped by the idle rule.
- Code: `mobile/src/cloud/use-open.ts:22`, `due.ts:20`
- Covered by: left-open.test.ts: stops the machine of a visible tab nobody touches; mobile open.test.ts: stops asking the server once the person leaves

## Working

### W01 A normal edit

**ok** · web, phone web, app

- Expected: In the source at once, saved within seconds.
- Actual: The machine tells the server when files settle, 5 s after the last change.
- Code: `settle-watcher.ts:11`, `autosave.ts:168`
- Covered by: autosave-all.test.ts: saves a change that is a few seconds old; journeys 2 and 17

### W02 The first edit on a project before the first save check

**gap, loses work, proven** · web, phone web, app

- Expected: Saved.
- Actual: The first check takes the files as they are, edit included, as already saved. Nothing is sent, the page says saved just now. The next edit or a clean stop repairs it, a machine that dies first loses it.
- Code: `autosave.ts:178`, `saved-proof.ts:14`
- Covered by: none. Tests always check once before the edit

### W03 Edit of a style shared by several elements

**ok** · web, phone web, app

- Expected: The person who edits decides.
- Actual: They are asked, and nobody has to sit at the host.
- Production: depends on the host inside the machine image, not on main.
- Code: `inspect/src/host/share/client.ts:148`
- Covered by: relay/e2e/cloud-member.e2e.test.ts; journey 17

### W04 An agent works while the person watches

**ok** · web, phone web, app

- Expected: Counts as use.
- Actual: Agent steps extend the lease.
- Code: `npx/src/lease.ts:8`
- Covered by: npx lease.test.ts: counts an agent working as use

### W05 An agent works over 30 min with every tab closed

**gap, person stuck, traced** · web, phone web, app

- Expected: It finishes, the person comes back to it.
- Actual: The relay drops a host with no visitor after 30 min and the host does not come back. The machine stays on with no host, see O21.
- Code: `relay/src/limits.ts:13`, `inspect/src/host/share/client.ts:48`, `relay/src/session.ts:772`
- Covered by: none

### W06 Nobody touches it

**ok** · web, phone web, app

- Expected: Asked "Still there?", then it sleeps.
- Actual: Asked a minute before, saved, stopped.
- Code: `inspect/src/lease/host.ts:3`, `due.ts:20`
- Covered by: lease/host.test.ts; left-open.test.ts; journey 9

### W07 Works for four hours

**gap, wrong words, traced** · web, phone web, app

- Expected: Warned, or goes on.
- Actual: Stopped at four hours. A person who is active gets no question, because the question is skipped after recent use. If it shows, Stay does nothing.
- Code: `reaper.ts:55`, `inspect/src/lease/host.ts:55`, `lease.ts:23`
- Covered by: left-open.test.ts: is stopped at the four hour maximum however busy it is (server only)

### W08 Credits run out while working

**ok** · web, phone web, app

- Expected: Told, an hour to top up, work saved.
- Actual: One hour, then stopped once the work is saved.
- Code: `charge-and-stop.ts:12`
- Covered by: charge-and-stop.test.ts; service.test.ts: saves the work out when the credits run out

### W09 Opened again after a stop for credits

**gap, wrong words, traced** · web, phone web, app

- Expected: Clean start.
- Actual: The old "credits out" time stays on the row. Until the next pass the page says credits are out. If they run out again the hour of grace is already over.
- Code: `service.ts:500`, `charge-and-stop.ts:14`
- Covered by: none

### W10 Team limit reached while working

**ok** · web, phone web, app

- Expected: Ten minutes of warning, then saved and stopped, told why.
- Actual: Warned in the editor and on the page.
- Production: main stops with no warning.
- Code: `reaper.ts:57`, `src/lib/cloud/client/sandbox-view.ts:56`
- Covered by: reaper.test.ts: is warned first; lease/host.test.ts: says at once that the team limit will stop the machine

### W11 Connection lost for a moment

**ok** · web, phone web, app

- Expected: Comes back, no edit lost or doubled.
- Actual: Reconnects, sends again what was not confirmed.
- Code: `inspect/src/webview/socket-link.ts:29`
- Covered by: socket-link.test.ts: sends an edit again after a reconnect until the host answers it

### W12 Phone locked or tab in the background past the sleep

**gap, loses work, proven** · web, phone web, app

- Expected: On return: it slept, open again.
- Actual: The dropped socket gets 410 from the relay, which the browser reports as a plain close. The editor retries for ever and shows nothing. Edits made then stay in memory and go on reload.
- Code: `inspect/src/webview/socket-link.ts:69`, `packages/share-protocol/src/close.ts:17`, `relay/src/session.ts:331`
- Covered by: socket-link.test.ts: stops reconnecting when the relay closed the session (only while connected)

### W13 It goes to sleep with the editor open and connected

**gap, wrong words, traced** · web, phone web

- Expected: It slept, open again.
- Actual: Says "The host ended this session" and "See what was shared". The link does lead back and reopens.
- Code: `inspect/src/webview/SessionEnded.svelte:3`
- Covered by: relay-side test only

### W14 The same, in the app

**gap, person stuck, traced** · app

- Expected: Back to the opening screen of the app.
- Actual: The link goes to the web page, where the app web view is not signed in, so a login page fills the editor and nothing on it closes it.
- Code: `inspect/src/webview/SessionEnded.svelte:4`, `mobile/app/editor.tsx:105`, `src/routes/s/[id]/+page.server.ts:73`
- Covered by: none

### W15 Save or Pull request pressed inside the editor

**gap, person stuck, traced** · web, phone web, app

- Expected: Saves to GitHub.
- Actual: The call goes to the editor address, and the host hands it to the dev server of the project. Says "Could not reach Feega. Try again.".
- Code: `inspect/src/webview/cloud-save.ts:1`, `inspect/src/host/share/routes.ts:20`, `src/lib/server/cloud/visit.ts:110`
- Covered by: cloud-save.test.ts (with a fake answer)

### W16 GitHub refuses the saves while the person works

**gap, loses work, traced** · web, phone web, app

- Expected: A red bar in the editor.
- Actual: The bar asks the same wrong address, gets nothing, never shows. The opening page has it, but people leave that page at once.
- Code: `inspect/src/webview/cloud-bar.ts:1`, `inspect/src/webview/cloud-bar.ts:11`
- Covered by: handlers.test.ts: carries the bar the editor draws (server only)

### W17 Edits a .env file or a file with a secret-looking string

**gap, loses work, proven** · web, phone web, app

- Expected: Told it is not saved.
- Actual: Left out of every save, page says saved, and it counts as proof that the machine can be deleted. If .gitignore names the file, git never lists it and it is not even in the held list. Kept while the disk lives, gone after a rebuild or the seven day deletion.
- Code: `packages/carry-on/src/secrets.ts:49`, `src/lib/cloud/saved-summary.ts:1`, `saved-proof.ts:10`
- Covered by: autosave.test.ts: holds back an env file and says so in the saved state (never shown)

### W18 A file over 25 MB in the project

**gap, loses work, traced** · web, phone web, app

- Expected: Told, the rest is saved.
- Actual: Nothing at all is saved until it goes. The opening page says so, the editor does not, see W16.
- Code: `collect.ts:13`, `autosave.ts:121`
- Covered by: work-out.test.ts: refuses, writing nothing, when files are too big

### W19 Two people edit together

**ok** · web, phone web, app

- Expected: Both land, each with a name.
- Actual: Both land.
- Code: `inspect/src/host/share/client.ts:253`
- Covered by: relay/e2e/collab.e2e.test.ts; relay/e2e/cloud-member.e2e.test.ts

### W20 A person is removed from the team while inside

**unknown** · web, phone web, app

- Expected: Out at once.
- Actual: Removal is sent to paired computers. No call for cloud sessions was found, whose pass lasts up to 12 hours.
- Code: `src/lib/server/cloud/host-live.ts:33`
- Covered by: none found

### W21 New keys or another app chosen while others are in

**ok** · web, phone web, app

- Expected: Host restarts, others follow.
- Actual: New share, old one closed, the old link follows.
- Code: `service.ts:260`, `src/lib/server/cloud/successor.ts:10`
- Covered by: service.test.ts: restarts the host with the values saved; loop.test.ts: sends people in the old link to the live session

## Leaving

### L01 Closes the tab

**ok** · web, phone web

- Expected: Saved, sleeps by itself.
- Actual: Stopped 6 to 9 min after the last use.
- Code: `due.ts:20`, `vercel.json:47`
- Covered by: left-open.test.ts: is stopped within ten minutes of being left; journey 3

### L02 Back to projects from the editor

**ok** · web, phone web, app

- Expected: Projects list, machine sleeps later.
- Actual: Goes back, the idle rule stops it.
- Code: `inspect/src/webview/phone-leave.ts:10`, `mobile/app/editor.tsx:26`
- Covered by: phone-leave.test.ts; handle.test.ts

### L03 App killed

**ok** · app

- Expected: Nothing lost, sleeps by itself.
- Actual: Same as a closed tab.
- Code: `due.ts:20`
- Covered by: left-open.test.ts: stops by itself when the phone app is closed and nothing asks anything

### L04 Leaves right after an edit

**ok** · web, phone web, app

- Expected: The edit is saved.
- Actual: The machine reports it 5 s later, with nobody there.
- Code: `settle-watcher.ts:34`
- Covered by: settle-watcher.test.ts; settled.test.ts: saves right away what changed seconds ago

## Stopping and saving

### S01 Stop, private repo, save works

**ok** · web, phone web, app

- Expected: Work on GitHub, then stopped.
- Actual: Saved to the hidden ref and to a feega/ branch.
- Code: `backstop.ts:58`
- Covered by: backstop.test.ts; journeys 3 and 4

### S02 Stop, public repo

**gap, wrong words, proven** · web, phone web, app

- Expected: Private copy only, GitHub when I say so.
- Actual: Every stop with changes pushes a feega/ branch to the public repo. The page says it goes there only when you say so.
- Code: `backstop.ts:63`, `src/lib/cloud/client/saved-view.ts:13`
- Covered by: private-wip.test.ts covers the autosave, not the stop

### S03 GitHub refuses or is not linked

**ok** · web, phone web, app

- Expected: Private copy, told so.
- Actual: Copied for 14 days, longer when it is the only one.
- Code: `backstop.ts:27`, `clean-saved.ts:29`
- Covered by: backstop.test.ts; copy-proof.test.ts; clean-saved.test.ts: never expires a copy while it is the only copy

### S04 Neither GitHub nor the copy works

**ok** · web, phone web, app

- Expected: Held a while, disk kept, mail sent.
- Actual: Held 20 min, then stopped with its disk. The mail says so. See O26 for what can happen next.
- Code: `limits.ts:14`, `reaper.ts:96`
- Covered by: left-open.test.ts: retries the save at every reaper pass for twenty minutes

### S05 Machine dies before the stop

**ok** · web, phone web, app

- Expected: Back to the last save.
- Actual: Row closed, disk kept if it exists, else rebuilt from the saved work.
- Code: `reaper.ts:53`, `service.ts:365`
- Covered by: reaper.test.ts: closes a row the provider already stopped; journey 21

### S06 One machine does not answer while others need saving

**ok** · web, phone web, app

- Expected: The others are saved.
- Actual: Each is tried on its own.
- Production: main stops at the first that fails.
- Code: `autosave-all.ts:57`
- Covered by: autosave-all.test.ts: saves the machines after one that does not answer

### S07 Many machines and little time in one pass

**unknown** · web, phone web, app

- Expected: All get their turn.
- Actual: Stops after 75 s of saving and 150 s in all. The list has no order, so the same ones may always be last.
- Code: `limits.ts:21`, `ledger-db.ts:307`
- Covered by: reaper.test.ts: stops reaping when its time is up

### S08 The provider will not stop it

**ok** · web, phone web, app

- Expected: Not called stopped, tried again.
- Actual: Failed as stop_failed, stopped by the next passes.
- Code: `service.ts:826`, `reaper.ts:71`
- Covered by: service.test.ts: marks the row failed to stop; reaper.test.ts: stops a provider sandbox that still runs while its row says failed

### S09 Someone opens at the moment it stops

**ok** · web, phone web, app

- Expected: One of the two wins cleanly.
- Actual: The stop takes the row only if the deadline did not move.
- Production: main can stop a machine someone just joined.
- Code: `service.ts:831`
- Covered by: stop-claim-db.test.ts; reaper.test.ts: the join wins

### S10 Team limit reached and the save fails

**gap, machine left running, traced** · web, phone web, app

- Expected: Stopped soon after the warning.
- Actual: Kept on until four hours and 20 min after its start, over the limit all the time.
- Code: `reaper.ts:105`
- Covered by: none for a failed save at the cap

## Returning

### R01 Same day

**ok** · web, phone web, app

- Expected: Same work, quick.
- Actual: Same disk.
- Code: `service.ts:451`
- Covered by: journeys 4 and 19

### R02 After seven days, work saved

**ok** · web, phone web, app

- Expected: New machine, same work.
- Actual: Deleted after seven days asleep, rebuilt from the save.
- Code: `reaper.ts:318`
- Covered by: reaper.test.ts: deletes a sandbox idle for seven days when its work is saved; journey 21

### R03 After seven days, work not saved

**gap, machine left running, traced** · web, phone web, app

- Expected: Kept, told, not for ever.
- Actual: Kept with no end, one mail, disk paid for ever. The mail says "Your machine is still running", it is asleep.
- Code: `reaper.ts:328`, `alert-mail.ts:19`
- Covered by: reaper.test.ts: keeps it when the work is not all saved, and tells the owner once

### R04 GitHub not linked, never edited, a week later

**gap, wrong words, traced** · web, phone web, app

- Expected: Deleted in silence.
- Actual: Nothing proves the work is saved, so it is kept and the person is mailed that their work is not saved.
- Code: `autosave-all.ts:23`, `saved-proof.ts:14`
- Covered by: none

### R05 Old session link, on the web

**ok** · web, phone web

- Expected: The live session, or the project opens.
- Actual: Goes to a session with a host, else to the opening page.
- Production: main hands over sessions that never had a host.
- Code: `src/routes/s/[id]/+page.server.ts:116`, `src/lib/server/cloud/successor.ts:20`
- Covered by: loop.test.ts; successor.test.ts

### R06 App comes back to an editor whose machine slept

**gap, person stuck, traced** · app

- Expected: The machine starts again.
- Actual: Asks for the same ended session. "The project could not open. Try again in a moment." Try again does the same for ever. Only going back and tapping the project works.
- Code: `mobile/app/editor.tsx:48`, `src/routes/api/v1/mobile/session/+server.ts:50`, `mobile/src/editor/session.ts:62`
- Covered by: session.test.ts: is a server failure, to try again, when the session just ended

### R07 Conflicting changes on GitHub

**ok** · web, phone web, app

- Expected: Mine stays, theirs next to it, told.
- Actual: Both kept, notes on the opening page.
- Code: `start-point.ts:33`, `src/routes/app/sandbox/[project]/+page.svelte:343`
- Covered by: start-point.test.ts: keeps both versions; update-in-place.test.ts: keeps both

### R08 Repo renamed or deleted on GitHub

**unknown** · web, phone web, app

- Expected: Told, work still reachable.
- Actual: The commit is not found. With saved work it tries the old base, without it says there is no commit.
- Code: `handlers.ts:106`
- Covered by: none

## Billing

### M01 Time awake

**ok** · web, phone web, app

- Expected: Each minute once.
- Actual: Minute by minute, with an id that cannot repeat.
- Code: `machine-billing.ts:38`
- Covered by: machine-billing.test.ts: charges each whole minute once; machine-billing-sql.test.ts: no more when two ticks run at once

### M02 Time asleep

**ok** · web, phone web, app

- Expected: Free.
- Actual: Charged up to the stop, from the first minute again on reopen.
- Code: `machine-billing.ts:40`
- Covered by: machine-billing.test.ts: charges a stopped machine up to its stop; machine-billing.test.ts: charges a reopened machine from its first minute again

### M03 Time spent opening

**gap, wrong charge or false limit, traced** · web, phone web, app

- Expected: Decided on purpose, and said.
- Actual: Charged from the tap, installing included, when the open succeeds. A failed open is free.
- Code: `machine-billing-db.ts:13`, `service.ts:500`
- Covered by: none

### M04 Held awake because our save fails

**gap, wrong charge or false limit, traced** · web, phone web, app

- Expected: Not on the person.
- Actual: Charged as normal, up to 20 min past idle.
- Code: `reaper.ts:114`, `machine-billing-db.ts:13`
- Covered by: none

### M05 Opened again before the last pass charged

**gap, wrong charge or false limit, traced** · web, phone web, app

- Expected: The last minutes are charged.
- Actual: The counter restarts at zero, so up to 3 min of the run before are never charged.
- Code: `service.ts:500`
- Covered by: none

### M06 Machine that crashed or slept by itself

**ok** · web, phone web, app

- Expected: Charged to when it really stopped.
- Actual: The provider time is used, else the pass that saw it.
- Code: `service.ts:704`
- Covered by: reaper.test.ts: records the stop at the time the provider says; agent37-billing.test.ts

### M07 Session left open in the books

**ok** · web, phone web, app

- Expected: Closed by itself.
- Actual: Closed at the last known life.
- Code: `reaper.ts:285`
- Covered by: reaper-ghosts-db.test.ts; reaper.test.ts: closes it where the row stopped

### M08 Machine with no row

**ok** · web, phone web, app

- Expected: Stopped, later deleted.
- Actual: Stopped after 15 min, deleted after a day unless a project may own it.
- Code: `reaper.ts:68`
- Covered by: reaper.test.ts: is stopped, not deleted, once it is fifteen minutes old

### M09 The pass runs out of time before charging

**unknown** · web, phone web, app

- Expected: Charged next time.
- Actual: Charging comes after the reaper in the same 300 s call. Missed minutes are caught up for 24 hours. Not measured with many machines.
- Code: `cron.ts:57`, `machine-billing-db.ts:14`
- Covered by: machine-billing.test.ts: charges the minutes a missed tick left behind
