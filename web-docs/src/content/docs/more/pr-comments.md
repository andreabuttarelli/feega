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

Copy this into `.github/workflows/feega.yml`. Replace the `Check pages` step with whatever writes `report.json` for your project.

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
      - name: Check pages
        run: ./scripts/feega-check.sh > report.json
      - name: Comment on the pull request
        run: npx feega pr-comment report.json
        env:
          GH_TOKEN: ${{ github.token }}
```

## What is not automatic yet

Feega does not run a headless browser over your pages in CI yet: producing `report.json` is up to you. The command only formats the report and posts the comment.
