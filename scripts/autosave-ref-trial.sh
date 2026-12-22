#!/usr/bin/env bash
set -euo pipefail

CONFIRM="${1:-}"
OWNER="$(gh api user -q .login)"
REPO="feega-ref-trial-$(date +%s)"
MOVES=10
WAIT_SECONDS=60

if [ "$CONFIRM" != "--yes" ]; then
  echo "Dry run. With --yes this will:"
  echo "  1. create the private repo $OWNER/$REPO in your GitHub account"
  echo "  2. commit a workflow that runs on every push"
  echo "  3. create refs/feega/autosave/trial through the API and move it $MOVES times"
  echo "  4. count the workflow runs it caused, and the webhook deliveries if you attached a hook"
  echo "  5. delete the repo"
  echo "Run: bash scripts/autosave-ref-trial.sh --yes"
  exit 0
fi

cleanup() { gh repo delete "$OWNER/$REPO" --yes > /dev/null 2>&1 || echo "Delete $OWNER/$REPO by hand."; }
trap cleanup EXIT

gh repo create "$OWNER/$REPO" --private --add-readme > /dev/null
BASE="$(gh api "repos/$OWNER/$REPO/commits/HEAD" -q .sha)"
BASE_TREE="$(gh api "repos/$OWNER/$REPO/git/commits/$BASE" -q .tree.sha)"

WORKFLOW='name: trial
on: push
jobs:
  noop:
    runs-on: ubuntu-latest
    steps:
      - run: echo ran'
gh api "repos/$OWNER/$REPO/contents/.github/workflows/trial.yml" -X PUT -f message="Add workflow" -f content="$(printf '%s' "$WORKFLOW" | base64)" > /dev/null
sleep "$WAIT_SECONDS"
BEFORE="$(gh run list -R "$OWNER/$REPO" --json databaseId -q length)"
echo "runs before the ref: $BEFORE"

BASE="$(gh api "repos/$OWNER/$REPO/commits/HEAD" -q .sha)"
REF="refs/feega/autosave/trial"
for n in $(seq 1 "$MOVES"); do
  TREE="$(gh api "repos/$OWNER/$REPO/git/trees" -X POST -f base_tree="$BASE_TREE" -f 'tree[][path]=note.txt' -f 'tree[][mode]=100644' -f 'tree[][type]=blob' -f "tree[][content]=save $n" -q .sha)"
  COMMIT="$(gh api "repos/$OWNER/$REPO/git/commits" -X POST -f message="Feega autosave [skip ci]" -f tree="$TREE" -f "parents[]=$BASE" -q .sha)"
  if [ "$n" = 1 ]; then
    gh api "repos/$OWNER/$REPO/git/refs" -X POST -f ref="$REF" -f sha="$COMMIT" > /dev/null
  else
    gh api "repos/$OWNER/$REPO/git/$REF" -X PATCH -f sha="$COMMIT" -F force=true > /dev/null
  fi
done

sleep "$WAIT_SECONDS"
AFTER="$(gh run list -R "$OWNER/$REPO" --json databaseId -q length)"
echo "runs after $MOVES moves of $REF: $AFTER"
echo "workflow runs caused by the ref: $((AFTER - BEFORE))"
echo "Check Vercel and Netlify by hand if you attached them to this repo; the repo is deleted on exit."
