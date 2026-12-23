#!/usr/bin/env bash
set -euo pipefail

PROBE_JOB="$1"
PRIMARY="macos-15-intel"
FALLBACK="macos-latest"
QUEUE_LIMIT_SECONDS=240
POLL_SECONDS=10

waited=0
while [ "$waited" -lt "$QUEUE_LIMIT_SECONDS" ]; do
  status=$(gh run view "$GITHUB_RUN_ID" --repo "$GITHUB_REPOSITORY" --json jobs --jq ".jobs[] | select(.name == \"$PROBE_JOB\") | .status")
  if [ "$status" = "in_progress" ] || [ "$status" = "completed" ]; then
    echo "runner=$PRIMARY" >> "$GITHUB_OUTPUT"
    exit 0
  fi
  sleep "$POLL_SECONDS"
  waited=$((waited + POLL_SECONDS))
done

echo "runner=$FALLBACK" >> "$GITHUB_OUTPUT"
echo "No $PRIMARY runner in ${QUEUE_LIMIT_SECONDS}s: macOS jobs use $FALLBACK. The extension and npx do not wait for it." >> "$GITHUB_STEP_SUMMARY"
echo "::warning::$PRIMARY not available in ${QUEUE_LIMIT_SECONDS}s, using $FALLBACK"
