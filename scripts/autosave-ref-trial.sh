#!/usr/bin/env bash
set -euo pipefail

CONFIRM="${1:-}"
OUT="${TRIAL_OUT:-/tmp/feega-autosave-trial}"
OWNER="$(gh api user -q .login)"
REPO="feega-autosave-trial-$(date +%Y%m%d-%H%M%S)"
FULL="$OWNER/$REPO"
HIDDEN="refs/feega/autosave/trial"
BRANCH="feega/trial"
WAIT_SECONDS=45
MOVES=3

if [ "$CONFIRM" != "--yes" ]; then
  echo "Dry run. With --yes this will create the private repo $FULL, run the trial, try to delete exactly that repo."
  exit 0
fi

if gh api "repos/$FULL" > /dev/null 2>&1; then
  echo "$FULL already exists. Stopping."
  exit 1
fi

mkdir -p "$OUT"
CREATED=no
cleanup() {
  if [ "$CREATED" != yes ]; then
    return
  fi
  gh repo delete "$FULL" --yes > "$OUT/delete.txt" 2>&1 && echo "deleted $FULL" || echo "NOT deleted, delete $FULL by hand: $(head -c 200 "$OUT/delete.txt")"
}
trap cleanup EXIT

save() { cat > "$OUT/$1.json"; }
api() { gh api -i "$@" 2>&1 || true; }

gh repo create "$FULL" --private --add-readme > /dev/null
CREATED=yes
BASE="$(gh api "repos/$FULL/commits/HEAD" -q .sha)"
BASE_TREE="$(gh api "repos/$FULL/git/commits/$BASE" -q .tree.sha)"
DEFAULT="$(gh api "repos/$FULL" -q .default_branch)"

printf 'name: trial\non: [push, pull_request]\njobs:\n  noop:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ran\n' > "$OUT/trial.yml"
gh api "repos/$FULL/contents/.github/workflows/trial.yml" -X PUT -f message="Add workflow" -f content="$(base64 < "$OUT/trial.yml")" > /dev/null
sleep "$WAIT_SECONDS"
BEFORE="$(gh run list -R "$FULL" --json databaseId -q length)"
echo "runs before: $BEFORE"
BASE="$(gh api "repos/$FULL/commits/HEAD" -q .sha)"
BASE_TREE="$(gh api "repos/$FULL/git/commits/$BASE" -q .tree.sha)"

commit_of() {
  local text="$1" message="$2" tree
  tree="$(gh api "repos/$FULL/git/trees" -X POST -f base_tree="$BASE_TREE" -f 'tree[][path]=note.txt' -f 'tree[][mode]=100644' -f 'tree[][type]=blob' -f "tree[][content]=$text" -q .sha)"
  gh api "repos/$FULL/git/commits" -X POST -f message="$message" -f tree="$tree" -f "parents[]=$BASE" -q .sha
}

echo "== moving a ref that does not exist (what moveRef tries first)"
FIRST="$(commit_of 'save 1' 'Feega autosave')"
api "repos/$FULL/git/$HIDDEN" -X PATCH -f sha="$FIRST" -F force=true | save patch-missing
echo "== creating the hidden ref"
api "repos/$FULL/git/refs" -X POST -f ref="$HIDDEN" -f sha="$FIRST" | save create-hidden
for n in $(seq 2 "$MOVES"); do
  NEXT="$(commit_of "save $n" 'Feega autosave')"
  api "repos/$FULL/git/$HIDDEN" -X PATCH -f sha="$NEXT" -F force=true | save "move-hidden-$n"
done
LAST="$NEXT"

gh api "repos/$FULL/branches" -q '[.[].name]' | save branches
gh api "repos/$FULL/git/matching-refs/feega/autosave" -q '[.[].ref]' | save matching-refs
gh api "repos/$FULL/git/refs" -q '[.[].ref]' | save all-refs
git ls-remote "https://github.com/$FULL.git" > "$OUT/ls-remote.txt" 2>&1 || true
echo "branches: $(cat "$OUT/branches.json")"

sleep "$WAIT_SECONDS"
AFTER="$(gh run list -R "$FULL" --json databaseId -q length)"
echo "runs after the hidden ref moved $MOVES times: $AFTER (before $BEFORE)"

CLONE="$(mktemp -d)"
gh repo clone "$FULL" "$CLONE/other" -- -q > /dev/null 2>&1
git -C "$CLONE/other" fetch -q origin "$HIDDEN:refs/trial/restored" 2>&1 | head -3
RESTORED="$(git -C "$CLONE/other" rev-parse refs/trial/restored)"
echo "restored on another clone: $RESTORED expected $LAST"
git -C "$CLONE/other" show refs/trial/restored:note.txt > "$OUT/restored-note.txt"
rm -rf "$CLONE"

api "repos/$FULL/git/$HIDDEN" -X DELETE | save delete-hidden
api "repos/$FULL/git/$HIDDEN" | save get-after-delete

echo "== visible branch and pull requests"
VISIBLE="$(commit_of 'visible save' 'Feega: save work')"
api "repos/$FULL/git/refs" -X POST -f ref="refs/heads/$BRANCH" -f sha="$VISIBLE" | save create-branch
api "repos/$FULL/pulls" -X POST -f title="Feega trial" -f head="$BRANCH" -f base="$DEFAULT" -f body="trial" | save open-pull
api "repos/$FULL/pulls" -X POST -f title="Feega trial" -f head="$BRANCH" -f base="$DEFAULT" -f body="trial" | save open-pull-again
api "repos/$FULL/pulls?state=open&head=$(printf '%s' "$OWNER:$BRANCH" | sed 's/:/%3A/;s#/#%2F#g')" | save find-pull
api "repos/$FULL/pulls?state=open&head=$OWNER:$BRANCH" | save find-pull-plain
api "repos/$FULL/pulls?state=open&head=$OWNER:no-such-branch" | save find-pull-none
NEXT2="$(commit_of 'visible save 2' 'Feega: save work')"
api "repos/$FULL/git/refs/heads/$BRANCH" -X PATCH -f sha="$NEXT2" -F force=false | save update-branch-nonff
api "repos/$FULL/compare/$DEFAULT...$VISIBLE" | save compare-ahead
api "repos/$FULL/compare/$DEFAULT...$BASE" | save compare-merged
api "repos/$FULL/git/refs/heads/nope" | save refs-missing
sleep 20
echo "runs after the visible branch and pull request: $(gh run list -R "$FULL" --json databaseId -q length)"
echo "payloads in $OUT"
