# One decision

A proposal, not code. One pure function answers "what is true and what do we do" for a project. Facts go in, one outcome from a closed list comes out. It calls nothing, reads no clock and writes nothing.

Today `open`, `statusOf`, the reaper rules, `successorOf`, `shareLink`, the page and the app each read some of the facts and decide alone. Every fault of the last day, and most of the gaps in [GAPS.md](GAPS.md), is two of them deciding differently.

## Facts

| Fact | Values | Read from |
|---|---|---|
| `row` | none, creating, installing, starting, running, stopping, stopped, failed, deleted | `cloud_sandboxes.state`. `warning` goes away, nothing writes it |
| `machine` | on, turning on, turning off, off, gone, unknown | the provider. Unknown when it did not answer, never read as gone |
| `host` | here, missing, closed, unknown | the relay |
| `disk` | complete, partial, none | complete once a boot reached "starting". A new column on the row, written once |
| `work` | saved, not saved, unknown | `holderOf`, with held files counted as not saved |
| `boot` | quiet, busy, ready, failed | the stage file and the busy probe |
| `age` | of the claim: fresh or old, limit `BOOT_STALL_MS` | `started_at` |
| `lease` | in time, idle, past maximum | `deadline_at`, `last_activity_at`, `started_at` |
| `limit` | none, over (nobody told yet), warned, due (the warning is over) | team cap, credits, global cap |
| `tried` | whether the boot was already launched a second time | a mark on the machine |
| `elsewhere` | yes with a session id, or no | the relay probe of the other shares of the project |
| `gate` | open, or refused with its reason | plan, role, GitHub, keys, provider room |
| `ask` | open, look, tick | who is asking: a person who taps, a poll, the reaper |

## Outcomes

| Outcome | Effect | Person sees |
|---|---|---|
| Enter | extend the lease | the editor |
| EnterElsewhere | none | the editor on the computer that has it open |
| WaitBoot | none | the opening steps |
| WaitSave | none | "Saving your last changes, then opening" |
| WaitUnknown | none | "The machine is not answering", then try again |
| Relaunch | run the boot script once more, on the same machine | the opening steps |
| RestartHost | start the host, on a new share when the old one is closed | the opening steps |
| Create | make the first machine | the opening steps |
| Resume | wake the same disk | the opening steps |
| Rebuild | new machine from the saved work, old disk kept until `work` is saved | the opening steps |
| Fail | stop, write the reason, no save | the reason and try again |
| CloseRow | write stopped, close the share | asleep, opens on a tap |
| SaveThenStop | save, then stop | the warning, then asleep |
| StopNow | stop with no save | asleep |
| Hold | keep it on for a set time, then stop and keep the disk | "Not saved yet" |
| Warn | set the time it will stop | when and why |
| Refuse | none | the reason and what to do |
| Rest | none | asleep, opens on a tap |
| Keep | none | nothing changes |

`look` never changes anything on its own. It gets the same outcome and only draws it. The one exception is a boot in progress, where a poll may carry out Relaunch, Fail or the move to running, as today.

## Table

The first line that fits wins. `*` means any value.

| # | row | machine | host | other facts | ask | outcome |
|---|---|---|---|---|---|---|
| 1 | running | on | here | * | open | Enter |
| 2 | running | on | here | * | look | Keep |
| 3 | running | on | * | lease idle, past maximum | tick | SaveThenStop |
| 4 | running | on | * | limit due | tick | SaveThenStop |
| 5 | running | on | * | limit over | tick | Warn |
| 6 | running | on | missing, closed | * | open, tick | RestartHost |
| 7 | running | on | missing, closed | * | look | WaitBoot |
| 8 | running | on | * | * | tick | Keep |
| 9 | running | on | unknown | * | open, look | WaitUnknown |
| 10 | running | turning on, turning off | * | * | open, look | WaitBoot |
| 11 | running | turning on, turning off | * | * | tick | Keep |
| 12 | running | off, gone | * | * | * | CloseRow |
| 13 | creating, installing, starting | on, turning on, turning off, off, gone | * | boot failed | * | Fail |
| 14 | creating, installing, starting | on | here | boot ready | open | Enter |
| 15 | creating, installing, starting | on | here | boot ready | look, tick | Keep |
| 16 | creating, installing, starting | on, turning on, turning off, off, gone | * | age fresh | * | WaitBoot |
| 17 | creating, installing, starting | on | * | boot busy, ready | * | WaitBoot |
| 18 | creating, installing, starting | on | * | disk partial, none. tried no | * | Relaunch |
| 19 | creating, installing, starting | on, turning on, turning off, off, gone | * | * | * | Fail |
| 20 | stopping | * | * | * | open, look | WaitSave |
| 21 | stopping | on | * | * | tick | StopNow |
| 22 | stopping | turning on, turning off, unknown | * | * | tick | Keep |
| 23 | stopping | off, gone | * | * | tick | CloseRow |
| 24 | none, stopped, failed, deleted | * | * | elsewhere yes | open | EnterElsewhere |
| 25 | none, stopped, failed, deleted | * | * | gate refused | open | Refuse |
| 26 | none | * | * | * | open | Create |
| 27 | stopped, failed, deleted | unknown | * | * | open | WaitUnknown |
| 28 | stopped | turning on, turning off | * | * | open | WaitSave |
| 29 | stopped | on, off | * | disk complete | open | Resume |
| 30 | stopped, failed, deleted | * | * | * | open | Rebuild |
| 31 | stopped, failed, deleted | on | * | disk complete | tick | SaveThenStop |
| 32 | none, stopped, failed, deleted | on | * | * | tick | StopNow |
| 33 | none, stopped, failed, deleted | * | * | * | look, tick | Rest |
| 34 | * | unknown | * | * | open, look | WaitUnknown |
| 35 | * | unknown | * | * | tick | Keep |

Checked by a script that is not in the repo: 1,492,992 combinations of these facts, each one has a line, and no line is unused.

Rules on top of the table, each one a fault we had:

- SaveThenStop on a disk that is partial is StopNow. There is nothing to save (O04).
- SaveThenStop that could not save is Hold, for 20 minutes, at a cap too (S10).
- Removing a disk, by a rebuild or after seven days, needs `work` saved. No other proof counts (O26, W17).
- `unknown` is never read as gone, closed or here.
- After CloseRow on an open, decide again with the new facts, once.
- Keep on a boot that is ready also moves the row to running.
- `work` is not in the table. It decides what the save and the removal rules above do.
- A session link is not a separate decision. `/s/<sid>` and the mobile session find the project, ask for the same outcome as `open`, and follow it.

## The test that holds it

Generate every combination of the facts. For each one:

1. exactly one numbered line answers, and there is no default line. A combination without a line fails.
2. combinations that cannot happen are written in a second list, with the reason. A row that is neither in the table nor in that list fails.
3. no outcome removes a disk while `work` is not saved.
4. `look` never gets an outcome with an effect outside a boot.
5. every outcome has words on the web and words in the app. A missing sentence fails, which closes B03 and O14.

Every line above has a number, so a failing combination names the line it should have met.

## How it gets in

Each step ships alone and leaves things working.

| Step | What | Size | Closes |
|---|---|---|---|
| 0 | The fixes marked "before the release" in GAPS.md, on the code as it is | small each | the losses |
| 1 | The function, the table and the generated test. Nobody calls it. In `open`, `statusOf` and the reaper log where its answer differs from what they did | about 250 lines and a test | nothing yet, it shows which combinations are real |
| 2 | One reader of the facts, with one provider call and one relay call per ask | about 150 lines, removes the reads spread over `service.ts` | half of the disagreements in timing |
| 3 | The reaper follows it. Its two rule lists go | about 120 lines changed | O03, S10 |
| 4 | `open` and `statusOf` follow it. `relayClosed`, `hostMissing`, `resumable` and the recursion in `open` go | about 250 lines changed, the riskiest step, needs all journeys | O05, O20, O21, W05 |
| 5 | `/s/<sid>` and the mobile session follow it. `successorOf` goes | about 100 lines changed | R06 on the server side |
| 6 | Status sends the outcome. The page and the app draw it instead of working it out from `state`. Old apps keep reading `state` | about 200 lines, needs an app build | B03, B10, O02, O14, W14, R06 |

Steps 1 and 2 change nothing a person can see. After a week of step 1 in production the log says which lines of the table are never met and which combinations are missing.

The line counts are estimates from reading the code.
