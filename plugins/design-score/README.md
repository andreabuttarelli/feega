# Feega design score

An agent skill that grades the design of a web page from 0 to 100. It runs `npx feega score`, reads the measured JSON and the desktop and phone screenshots, then judges copy, taste and originality with the same rubric and answers with a score, a score per category and the fixes that matter. Inside a Feega project it offers to apply them in your source.

Install:

```
/plugin marketplace add andreabuttarelli/feega
/plugin install design-score@feega
```

Needs Node 20 or newer. The measurement installs Playwright into `~/.feega/import-runtime` on first use. The skill sends nothing anywhere: the page is opened on your computer.

Docs: https://docs.feega.app/more/design-score/. License: Apache-2.0.
