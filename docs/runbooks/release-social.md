# Release social assets

Every release ships 3:4 images and one screen-recording video per new feature.

- Images (1080x1440) go in the GitHub release notes, under `## In pictures`.
- Videos go on the feature's page on docs.feega.app.

Work dir: `~/Documents/feega-videos/social-<date>/` with `raw/`, `images/`, `videos/`, `posts.json`.
Scripts live in `scripts/social/` (paths inside point at the main checkout and `/private/tmp/social`). VS Code is `.../Contents/MacOS/Code`. Never `pkill` Code or Electron: other agents and the founder use it. Kill only your `soc-profile` processes.

## Raw captures

1. Fixtures: copy `inspect/test/fixtures/<app>` to `/private/tmp/social/ws/<app>`, `git init`, put the Brasa content in.
2. Build the extension: `cd inspect && node build.mjs`.
3. Capture, one VS Code at a time: `FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 node scripts/social/s1.mjs`, then `s3.mjs`, `s4.mjs`. Studio: `node studio-server.mjs &`, `node studio-shot.mjs`.
4. Never trigger the real agent. Never use ports 4700 or 5173. Run `clean.sh` after.
5. Copy the wanted full-window 2x PNGs from `/private/tmp/social/out/full/` into `raw/`. Keep every raw, uncomposited.

## Compose

`posts.json` lists per post: `out`, `raw`, `focus` (x, y, w, h in window CSS px: the feature), `theme` (`light` or `dark`), `title`, `sub`; optional `titleSize`, `zoom`.

```
node scripts/social/compose-post.mjs posts.json [out-name ...]
```

Rebuilds from `posts.json` and `raw/` alone, no recapture. Edit text or framing, rerun.

Layout (1080x1440): title and subtitle, then a gray stage of fixed height (860px, `#ededed` on white posts, `#2e2e2e` on black), then the logo footer. The full window sits inside the stage, scaled so the `focus` rect is fully visible with margin and centered; the rest of the window bleeds off the stage and is clipped. Never cut the feature: widen `focus` or capture a narrower window instead.

Style: uniform white or black background, no glows, mix both themes across a release. Titles in the landing's sans (BDO Grotesk, weight 400, tracking -4%), lowercase, two lines. Footer: Feega mark and lowercase `feega` wordmark in the text colour.

View every image at full resolution before uploading and check the feature is readable.

## Release notes

```
gh release upload <tag> images/*.png --clobber
```

Append to the body, keeping the existing notes: `## In pictures`, then one `![alt](asset-url)` per image with a short alt. Check with `gh release view <tag>`.

Before every capture, `p.tidy()` runs `cleanChrome`: it toggles the empty secondary side bar closed ("View: Close Secondary Side Bar" does not close it, the toggle does), clears notifications and dismisses the Feega notices ("Get Feega updates?"). Never ship a shot with a toast, a notice or that empty panel.

Capture widths: `WIN_W=1760` for editor features so wide panels fit, `WIN_W=1100` for the CMS list and editor. `FEEGA_REPO` points at the checkout whose `inspect/dist` is loaded; rebuild it first, stale dist lacks new features. Fixtures that edit source (translations, SEO) must be reset between runs: `git reset --hard` in the throwaway workspace. The social image fixture is a Brasa card in `public/og.png`.
