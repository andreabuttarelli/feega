---
title: Pull request comments
description: Post the design problems of a Feega check as one comment on a pull request, kept up to date on every push.
sidebar:
  order: 12
---

`npx feega pr-comment` turns a report of page problems into one comment on a pull request: a title such as "Feega: 2 design problems in this PR" and a table with the page, the problem, the reason and the file and line. The next run updates that same comment instead of adding another.

```bash
npx feega pr-comment report.json [--repo owner/name] [--pr N]
```

`report.json` is a list of pages with their problems, the same data the [problems list](/more/site-editor-extension/) shows. The command needs the GitHub CLI (`gh`) and a token in `GH_TOKEN`. In a `pull_request` workflow the repository and the number are read from the environment, so no flag is needed.

## Run it from a workflow

The `pr-check` action does all of it: it starts your app, opens the pages in a headless browser at desktop and phone size, and posts the comment. Copy this into `.github/workflows/feega.yml`.

```yaml
name: Feega
on: pull_request

permissions:
  pull-requests: write

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - uses: andreabuttarelli/feega/plugins/pr-check@main
        with:
          start: npm run dev
          url: http://localhost:5173
          routes: /,/pricing
```

| Input | Default | What |
| --- | --- | --- |
| `start` | required | The command that starts your app |
| `url` | `http://localhost:5173` | Where the app answers |
| `routes` | home page and its links | Comma-separated routes to check |
| `timeout` | `60` | Seconds to wait for the app |

Without `routes`, Feega checks the home page and the same-site links found on it, up to 20.

## Make the report yourself

`npx feega check` is the step the action runs. Use it on its own if you start the app another way.

```bash
npm i -D playwright && npx playwright install chromium
npx feega check --url http://localhost:5173 [--routes /,/pricing] [--out report.json]
```

It opens each route at 1280x800 and 390x844, checks the links, and writes `report.json` (default) for `pr-comment`. Playwright is not bundled with Feega: without it the command stops and tells you to install it.
