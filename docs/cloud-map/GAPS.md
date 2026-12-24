# Gaps

39 gaps, worst first. Code lines for each are in [USE-CASES.md](USE-CASES.md). "Proven" means a throwaway test reproduced it, "traced" means it was read in the code and not run.

How likely is a judgement from the code. Production data was not read.

## Close before the release

| # | Case | What | Reached by | Likely | Smallest fix |
|---|---|---|---|---|---|
| 1 | O04, proven | A stop during the fetch saves an empty project over the good one | Try again after 90 s, the app at 180 s, opening a second project | low per open, higher with a slow or large repo | A machine that has not reached "starting" is stopped with no save. The save also refuses when the machine lists no files |
| 2 | O26, proven | A rebuild removes the old disk when the last save had failed | a refused save, then a new machine image or a failed wake | low, and every release with a new image raises it | `retireOld` asks `holderOf`, as `secondOf` does |
| 3 | O03, proven | The reaper closes a project while it opens | a pass in the first seconds of an open | a few percent of opens, estimated | The close rule skips a boot younger than `BOOT_STALL_MS` |
| 4 | O05, proven | A machine stopped during the fetch reopens with no files, every time | the same taps as 1 | as 1 | Resume only a disk that reached "starting", else rebuild |
| 5 | S02, proven | Every stop pushes the work to a public repo | a public repo and any change | every time | The stop uses the private copy when the repo is public |
| 6 | W12, proven at the socket | Back in the tab after it slept: the editor looks alive, edits go nowhere | phone locked, tab in the background | high on phones | After a failed reconnect ask whether the session ended, then go to the opening page |
| 7 | R06, traced | The app asks for the ended session for ever | phone unlocked after it slept | high | On `session_ended` run the open again for the project |
| 8 | W14, traced | A web login page inside the app | the machine sleeps while the app is open | high | The app shows its own opening screen when the session ends |
| 9 | W15 and W16, traced | Save and Pull request cannot work in the editor, and the red bar never shows | pressing Save, or any refused save | every time | Send these calls through the host, which holds the machine pass |
| 10 | W02, proven | The first edit is called saved and is not | an edit before the first check on a new project | medium for the false word, low for a loss | The first check compares with the repo |
| 11 | O02, traced | The app stops a healthy first open at 180 s | an install over 3 min | medium, and it leads to 1 | Count from the last change of stage, and never stop a machine that moves |
| 12 | B03 and O14, traced | "Not available right now (out_of_credits)" in the app | no credits, or no room | certain when it happens | Two sentences |
| 13 | B06, on main only | Hours asleep use up the day | a machine reused in the same day | high | Release the fix that is on dev |

## Close right after

| # | Case | What | Likely | Smallest fix |
|---|---|---|---|---|
| 14 | W17, proven | `.env` and files with a secret are left out of saves in silence, then deleted with the machine | medium | Show the names. Before a deletion or rebuild count them as not saved. A file named in `.gitignore` is in no list, so the machine must be asked for it. The `.env` we make from the example must not count |
| 15 | W18, traced | One file over 25 MB stops all saving | low | Save the rest, name the file |
| 16 | O21 and W05, traced | Nothing restarts a dead host. Long agent runs with every tab closed end there | low, higher with agents | Restart the host when the machine is on and the relay has none for 30 s |
| 17 | O20, traced | A dead machine used in the last minute waits for the next pass | low | Open asks the provider once before it answers running |
| 18 | B17, traced | Two teams: the GitHub of the wrong one is used | certain for those people | Take the GitHub of the project's team |
| 19 | B13, proven | Every project ever opened counts 10 GB for ever, then the team is locked for the month | certain at 25 projects with a 20 USD cap, at 4 with 3 USD | Skip deleted rows, and clear `snapshot_bytes` on deletion |
| 20 | B14, traced | The stop for free spend also stops teams that pay | low today, certain at the cap | Apply it only to teams that are counted in it |
| 21 | B10, traced | The app cannot stop the other project | medium with two projects | Send the name, add the button |
| 22 | O10, traced | A long failure reason breaks the write and is lost | high on failed boots | Cut to 60 now, widen the column later |
| 23 | S10, traced | Over the limit and not saved: on for up to 4 h 20 min | low | Count the hold from the end of the warning |

## Can wait

| # | Case | What | Smallest fix |
|---|---|---|---|
| 24 | B11, traced | Use counts on whoever first opened the project | Record who started each run |
| 25 | B07, proven for the record | Daily hours and dollars skip a machine older than a day | One session record per run |
| 26 | B09, traced | People who left count as inside | Ask the relay who is there |
| 27 | W07, traced | Stopped at four hours with no warning | Warn for the maximum as for the cap, with no Stay |
| 28 | W09, traced | "Credits are out" shown after a top up | Clear the time on open |
| 29 | W13, traced | "The host ended this session" for a project that slept | "Your project went to sleep. Open it again." |
| 30 | B15, traced | "Project not found" when Cloud is off | Let the page load and show the reason it has |
| 31 | B19, traced | "No commit" when GitHub did not answer | Tell the two apart, add try again |
| 32 | B25, traced | "This request was refused" for a payment problem | Show the sentence the server sends |
| 33 | R03, traced | Unsaved machines are kept with no end | A second mail, then a date. This is a decision for the owner |
| 34 | R04, traced | Mail about unsaved work to people who changed nothing | No mail when the files match the repo |
| 35 | M03, traced | Opening time is charged | A decision: charge from running, or say it |
| 36 | M04, traced | People pay while our save fails | Do not charge the hold |
| 37 | M05, traced | Up to 3 min not charged on a quick reopen | Charge before the counter restarts. In the person's favour today |

Rows 9, 12 and 16 hold two cases each, and row 13 is a case that is ok on dev, so 37 rows cover 39 gaps.

## The rehearsal itself

- Journeys 9 and 12 ask for a row in the state `warning`. Nothing writes that state, so they cannot pass, and the runbook wants all of them green.
- The rehearsal runs the reaper every 5 minutes. Dev runs it every 3.
- No journey stops a machine during the fetch, runs a pass during an open, uses a second team, or comes back to a tab that slept.
- Unit tests use a database without the limits of the real one, which hid O10.

## Not known

- O15, O23: the whole path with the provider or the relay down.
- O29: two screens on the same failing boot.
- O30: whether Agent37 remembers an Idempotency-Key after a machine is deleted. Ask them.
- B22: what the app shows for several apps or missing keys.
- W20: whether a person removed from the team loses a Cloud session at once.
- S07, M09: what a pass does with many machines.
- R08: a repo renamed or deleted.
- The caps and flags set in production, and how often any of this happened there.
