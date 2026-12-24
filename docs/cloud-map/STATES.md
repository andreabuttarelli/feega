# States

Dev at `a6e82bfdd6`. Files with no folder are in `src/lib/server/cloud-sandbox/`.

## Sources of truth

| Source | Values | Written by | Read by | How long it can be wrong |
|---|---|---|---|---|
| Machine row, `cloud_sandboxes.state` | creating, installing, starting, running, stopping, stopped, failed, deleted. `warning` exists and nothing writes it | `create`, `resumed`, `advance`, `stopSandbox`, `closeRow`, `fail` in `service.ts`, `reapIdle` in `reaper.ts` | everything | until the next status poll while booting, else until the next reaper pass: 3 min on dev, 5 on main |
| Lease on the row: `deadline_at`, `last_activity_at`, `started_at`, `cap_stop_at`, `credits_out_at` | times | `activity`, `keepAlive`, cap rules, `charge-and-stop.ts` | reaper, status, the editor through `/me/lease` | use is reported once a minute, so up to 1 min. `credits_out_at` is not cleared by a new open, up to one pass |
| Provider, Agent37 | provisioning, starting, waking, running, stopping, stopped, sleeping, failed, deleted. Mapped to pending, running, stopping, stopped, failed, missing | the provider, our start, stop and remove, and its own sleep after 30 min | reaper each pass, status while booting, `extend`, `resumable` | the truth, when it answers. A state name we do not know is read as failed |
| Share session, `share_sessions` | live, closed. Also `expires_at` after 12 h and `last_seen_at` | `startSession`, `shares.close`, `touch` from polls and the reaper | `/s/<sid>`, mobile session, `hosting`, the projects list | `fail` does not close it, so a failed machine leaves it live until a pass finds it was never seen, after 10 min, or until 12 h. `touch` keeps it fresh from a poll, which proves nothing about the host |
| Relay session (Durable Object) | host connected or not, closed, kicked list. Host dropped after 30 min with no visitor | the host socket, `/close`, its own alarm | the probe in `relay-probe.ts`, every visitor | the truth for "is a host here". The probe adds "did not answer" after 8 s, which some callers read as yes and others as no |
| Host process and files on the machine | stage installing, starting, ready, ready with no app, failed. Host log and pid | the boot script, the host | status through a command on the machine | the stage file is written once. What is live is read again on each poll |
| Saved work, `cloud_saved_work`, hidden ref, `feega/` branch, private copy | base, last commit, saved tree, seen tree, copy, last error, held files | autosave, save on stop, start point, write check | `startingFrom`, `holderOf`, the save bar | seconds when the machine reports, else one pass. Two servers can write the row at once, the last one wins |
| Machine sessions, `cloud_sandbox_sessions` | start, stop, length, cost | `recordStart`, `bookSessions`, `reapGhosts` | caps, daily hours, global cap | one record per machine, rewritten on each run. While it runs the record holds only this run |
| Credit charge, `charged_minutes` | minutes paid | the charge after each reaper pass, `create` sets it to 0 | the next charge | one pass |
| Opening page on the web | its copy of status, plus opening, settled, retries, reopens | itself, polls every 1.5 or 4 s | the person | a failed poll is ignored in silence, so it can stay on the last answer |
| Editor socket | open, closed, ended | the browser | the edits, nothing on screen | "closed" for ever, see W12 |
| App | opening, loading, ready, stuck, failed, and the session id it was given | itself | the person | the id is never refreshed, see R06 |
| Caches | global spend 60 s, provider ids per server, "just entered" cookie 15 s | the server | open, reaper, `/s/<sid>` | as listed |

## What happens in each combination

Only combinations that can really happen. "Row" is the machine row, "share" the session on it.

| # | Row | Machine | Share | Relay | What the code does | What the person sees | Case |
|---|---|---|---|---|---|---|---|
| 1 | none | none | none | - | create | the opening steps | O01 |
| 2 | none or stopped | none | live, from a computer | host here | joins it | the editor | O19 |
| 3 | none or stopped | none | live, computer closed | no host | ignores it, creates | the opening steps. Main goes into the empty session | O19 |
| 4 | creating | none yet, or still off | none | - | a poll waits. **A reaper pass closes the row** | web opens twice, app waits 180 s | O03 |
| 5 | creating | none, the server died | none | - | failed after 90 s of silence, retried | the steps, then trying again | O12 |
| 6 | installing | on, fetching | live | no host yet | waits | the steps, "longer than usual" after 90 s | O01 |
| 7 | installing | on, fetching, somebody stops it | live | no host | **saves an empty project**, then stops | the next open has no files | O04 |
| 8 | stopped, disk half made | off | closed | closed | **resumes it as it is** | an empty project | O05 |
| 9 | starting | on | live | no host yet | waits, failed after 90 s of silence | the steps | O11 |
| 10 | running | on | live | host here | enters, adds time | the editor | O07 |
| 11 | running | on | live | **no host** | status says starting, nothing restarts the host | the steps, try again after 90 s. The app gives up at 180 s | O21 |
| 12 | running | on | live or closed | closed | new share, host restarted | the steps, then the editor | O22 |
| 13 | running | on | live | does not answer | taken as here | a browser error page, not checked | O23 |
| 14 | running | off or gone, used in the last minute | live | no host | open answers running, no provider call | the steps until the next pass, then opens | O20 |
| 15 | running | off or gone, used earlier | live | no host | the extend fails, row closed, opened again | the steps | O20 |
| 16 | running | on, idle | live | host here | asked, saved, stopped | "Still there?", then the session ended card | W06, W13 |
| 17 | running | on, save fails | live | host here | held 20 min, then stopped, disk kept | nothing in the editor | S04, W16 |
| 18 | running, over the cap, save fails | on | live | host here | **held until 4 h 20 min** | the warning, then nothing happens | S10 |
| 19 | stopping | turning off | live | closing | waits for stopped, then opens | "Saving your last changes, then opening" | O08 |
| 20 | stopping, the stop was lost | on | live | host here | stopped again at the next pass | the same words, a button after 3 min | S08 |
| 21 | stopped | off | closed | closed | resumes | the steps | O06 |
| 22 | stopped | off | closed | tab still open, socket was dropped | nothing | **the editor looks alive, edits go nowhere** | W12 |
| 23 | stopped | on, nobody owns it | closed | closed | stopped at the next pass, no save | nothing | M08 |
| 24 | stopped | gone | closed | closed | rebuilt from the saved work | the steps | S05 |
| 25 | stopped, new image, work saved | off | closed | closed | rebuilt, old one removed | the steps | O25 |
| 26 | stopped, new image, work **not** saved | off | closed | closed | rebuilt, **old one removed too** | the last work is gone | O26 |
| 27 | failed | off | **live** | no host | rebuilt on open. The share stays live until the clean-up | the reason and try again | O09 |
| 28 | failed, the stop did not take | on | live | host here | stopped at the next pass, no save | the reason and try again | S08 |
| 29 | stopped over 7 days, saved | off | closed | closed | deleted | the steps, on a new machine | R02 |
| 30 | stopped over 7 days, not saved | off | closed | closed | kept with no end, one mail | the mail says it is still running | R03 |
| 31 | deleted | gone | closed | closed | rebuilt from the saved work | the steps | R02 |
| 32 | any | does not answer | any | any | status answers 500, the page keeps the last answer | nothing new | O15 |

## Where main differs

- A share seen in the last three minutes is joined even with nobody behind it. A closed link can lead to a session that never had a host.
- Joining a running machine does not add time, and a stop can win over somebody who just came in.
- No stall check: a boot that died waits 15 minutes.
- No warning before a team limit stops a machine.
- One machine that does not answer stops the autosave of all the others.
- Hours asleep count as used hours.
- The reaper runs every 5 minutes, with no time budget.
- O03, O04, O05, O26, W02, W12, W15, W16, W17 and S02 are the same on main.
- The app's Cloud code is not on main.
