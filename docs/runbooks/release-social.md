# Release social assets

Every release ships 3:4 images and one screen-recording video per new feature.

- Images (1080x1440) go in the GitHub release notes, under `## In pictures`.
- Videos go on the feature's page on docs.feega.app.

Work dir: `~/Documents/feega-videos/social-<date>/` with `raw/`, `images/`, `videos/`, `posts.json`.
Scripts live in `scripts/social/` (paths inside point at the main checkout and `/private/tmp/social`).

## Raw captures

1. Fixtures: copy `inspect/test/fixtures/<app>` to `/private/tmp/social/ws/<app>`, `git init`, put the Brasa content in.
2. Build the extension: `cd inspect && node build.mjs`.
3. Capture, one VS Code at a time: `FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 node scripts/social/s1.mjs`, then `s3.mjs`, `s4.mjs`. Studio: `node studio-server.mjs &`, `node studio-shot.mjs`.
4. Never trigger the real agent. Never use ports 4700 or 5173. Run `clean.sh` after.
5. Copy the wanted full-window 2x PNGs from `/private/tmp/social/out/full/` into `raw/`. Keep every raw, uncomposited.

## Compose

`posts.json` lists per post: `out`, `raw`, `focus` (x, y, w, h in window CSS px), `side` (`left` or `right`, the edge that bleeds), `theme` (`light` or `dark`), `title`, `sub`; optional `titleSize`, `subTop`, `areaTop`, `zoom`.

```
node scripts/social/compose-post.mjs posts.json [out-name ...]
```

Rebuilds from `posts.json` and `raw/` alone, no recapture. Edit text or framing, rerun.

Style: uniform white or black background, no glows, mix both themes across a release. Titles in the landing's sans (BDO Grotesk, weight 400, tracking -4%), lowercase. The screenshot is the full window, scaled so it bleeds off a side edge, with the focus area centered. Footer: Feega mark and lowercase `feega` wordmark in the text colour.

View every image before uploading.

## Release notes

```
gh release upload <tag> images/*.png --clobber
```

Append to the body, keeping the existing notes: `## In pictures`, then one `![alt](asset-url)` per image with a short alt. Check with `gh release view <tag>`.

Before every capture, call `cleanChrome(page)` (or capture right after `openReal`): it closes the empty secondary side bar ("Drag a view here to display") and clears all notifications. Never ship a shot with a toast or that empty panel.
