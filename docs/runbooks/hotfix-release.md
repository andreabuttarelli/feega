# Hotfix release

A fix for a published version while `main` is ahead. The tags go on a branch cut from the release commit. `main` is not merged and not released. Nothing below runs without the founder's go.

## What the workflows do

- `release-vX.Y.Z` (`vscode-release.yml`) builds npx and the extension, runs `test` and `e2e`, then publishes npm, the Marketplace, Open VSX and the GitHub release. `desktop-vX.Y.Z` (`desktop-release.yml`) builds mac, Windows and Linux and overwrites the `desktop-latest` feed.
- `release-vX.Y.Z` also starts the desktop build, as a draft `desktop-vX.Y.Z`. It goes public, and `desktop-latest` is fed, only when the extension run is green. A manual `desktop-vX.Y.Z` tag still publishes on its own. The extension run skips `test` when `ci.yml` is green on that sha.
- The Mac app is Electron unless the repository variable `MAC_SHELL` is `tauri`. Turning it on makes the next release offer Tauri to every installed Electron app that reads `next`, so only the founder turns it on. Off, all three systems release as before and need no Tauri keys.
- Mac, Windows and Linux publish apart. A system whose build failed keeps its last version in `desktop-latest`, the others go out, and the run ends red. Re-run the failed jobs, or push a fix with a higher patch.
- With `MAC_SHELL=tauri` the Mac app is the Tauri build (`tauri-build.yml` with `release: true`). It stops without the certificate or the `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and `TAURI_UPDATER_PUBKEY` values. Windows and Linux stay on Electron.
- `latest-mac.json` keeps the last Electron version, served from its own `desktop-v` release, and lists Tauri under `next`. Electron 0.10.1 and older ignore `next`: one Electron release that reads it goes out before the first Tauri one, with a lower version.
- `latest-tauri.json` is the feed of installed Tauri apps.
- The Apple speech helper is not built per release: `dictation-helper.yml` builds it on dev when its sources change, and the release downloads it, checked against `scripts/dictation-helper.pin`. Only if it is missing does a Mac run.
- Every Mac job waits at most 4 minutes for `macos-latest` (probe job); after that all of them run on `macos-15-intel` and the run summary says so (`scripts/mac-runner.sh`). Workflow files are linted by `check:touched` with actionlint.
- Both build the tagged commit and take the version from the tag: all four surfaces carry one version.
- `ci.yml`, `deploy.yml` and `inspect-os.yml` run on `main` only. A tag push starts none of them.
- `verify` dispatches `deploy.yml` for `feega-landing` on `main`.
- `cloud-image` builds the Cloud machine image from the published npm version, checks it on a short paid machine, then, only when the repository variable `CLOUD_FOLLOWS_RELEASE` is `on`, sets `AGENT37_TEMPLATE` and `SANDBOX_HOST_PACKAGE` in production and dispatches `deploy.yml` for the app. If the image fails, Cloud keeps the previous one and the run ends red. The deploy ships what is on `main`.
- Publishing skips what already exists. A failed run is re-run, never re-tagged.
- Local tags go stale when a tag was moved. Trust `origin`.

## Prepare

1. `git fetch origin --tags --force`
2. `git ls-remote --tags origin 'release-vX.Y.Z' 'desktop-vX.Y.Z'` prints nothing.
3. The branch is cut from the commit of the last release tag (`git rev-list -n1 release-v<last>`), holds only the fixes, and has no workflow change.
4. `git log origin/dev --grep='<subject>'` finds each fix, so dev does not lose it.
5. Without publishing, on the branch: build npx and the extension, install the packed npx in a temp folder and open a small project, load the desktop build with a temp `--user-data-dir`, run the tests of each fix. Set `FEEGA_TELEMETRY=0 DO_NOT_TRACK=1`.
6. Release notes written in a file. Credit contributors only in the release that carries their work.

## Publish

Same commit for both tags. The extension first, because its `e2e` is the gate that failed before.

```
SHA=$(git rev-parse origin/hotfix-<name>)
git tag release-vX.Y.Z "$SHA"
git push origin release-vX.Y.Z
gh run watch
git tag desktop-vX.Y.Z "$SHA"
git push origin desktop-vX.Y.Z
gh run watch
gh release edit release-vX.Y.Z --notes-file <notes>
```

## Check

- `gh run list --limit 4` shows both runs green.
- `npm view feega dist-tags` has `latest` at the new version.
- `npx -y @vscode/vsce@3 show andreabuttarelli.feega` and `curl -s https://open-vsx.org/api/andreabuttarelli/feega` show it.
- `gh release list` has `release-vX.Y.Z` as Latest and `gh release view release-vX.Y.Z` has the notes.
- `gh release download desktop-latest -p latest-mac.json -O -` shows the version.

## Go back

- npm: `npm deprecate feega@X.Y.Z "<why>"`, then `npm dist-tag add feega@<last> latest`.
- Desktop feed: `gh release download desktop-v<last> -D <dir>`, then `gh release upload desktop-latest <dir>/* --clobber`. Updaters never downgrade: whoever took the fix stays on it.
- Cloud: set `AGENT37_TEMPLATE` and `SANDBOX_HOST_PACKAGE` to the "Cloud before" values in the summary of the `cloud-image` job, then `gh workflow run deploy.yml --ref main -f project=feega`.
- GitHub: `gh release delete release-vX.Y.Z --cleanup-tag`, same for `desktop-vX.Y.Z`. The previous release is Latest again.
- Marketplace and Open VSX: no downgrade. Roll forward with a higher patch.

### Stop offering Tauri on the Mac

For a serious fault in the first Tauri releases. Step 1 alone stops new moves, so it goes first.

1. Take `next` out of the Electron feed. Installed Electron apps then see their own last version and stay on it.

```
D=$(mktemp -d)
gh release download desktop-latest -p latest-mac.json -D "$D"
node -e 'const f=require("fs"),p=process.argv[1],m=JSON.parse(f.readFileSync(p));delete m.next;f.writeFileSync(p,JSON.stringify(m,null,2))' "$D/latest-mac.json"
gh release upload desktop-latest "$D/latest-mac.json" --clobber
```

2. Turn the switch off, so the next release does not offer Tauri again: `gh variable delete MAC_SHELL`.
3. Put the Electron downloads back behind the site's buttons. `<electron>` is the `version` left in `latest-mac.json`.

```
gh release download desktop-v<electron> -p 'Feega-mac-*' -D "$D"
gh release upload desktop-latest "$D"/Feega-mac-* --clobber
```

4. Check: `gh release download desktop-latest -p latest-mac.json -O -` has no `next`, and both of its addresses answer.

Who is already on Tauri stays on it: no updater downgrades.

- The app still opens: fix it and release a higher patch with `MAC_SHELL=tauri`. It arrives through `latest-tauri.json`, and Electron apps are offered it too.
- The app does not open: its updater cannot run either. The way out is by hand, the `.dmg` of `desktop-v<electron>` over the installed app. Say it in the release notes and on the download page.
- An Electron app that already downloaded Tauri installs it at the next quit. Step 1 cannot stop that one.

## After

- The fix is on `dev`. Delete the branch and any local tags.
- The next release on `dev` is a higher minor, so no tag collides.
- Lesson learned goes in `LESSONS.md` in the same commit.
