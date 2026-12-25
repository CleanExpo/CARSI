#!/usr/bin/env bash
# Runs one release check and keeps ONE open GitHub issue in step with it.
#   release-alert.sh <key|behind> <issue title>
# Check exit 0: closes the issue if it is open. 1: opens it if it is not. 2: could not look, touches
# no issue. The job always ends with the check's own exit code.
set -uo pipefail
mode="$1"
title="$2"
here="$(cd "$(dirname "$0")" && pwd)"

message=$(node "$here/production-deploy-gate.mjs" "$mode")
code=$?
echo "$message"
[ "$code" -gt 1 ] && exit "$code"

number=$(gh issue list --repo "$GITHUB_REPOSITORY" --state open --limit 200 --json number,title \
  | jq -r --arg t "$title" 'map(select(.title == $t))[0].number // empty') || exit 2

if [ "$code" -eq 1 ] && [ -z "$number" ]; then
  gh issue create --repo "$GITHUB_REPOSITORY" --title "$title" --assignee "${GITHUB_REPOSITORY%%/*}" \
    --body "${message#::error::}

Found by the Live Release Watch: $RUN_URL
This issue closes by itself once the check passes." || exit 2
elif [ "$code" -eq 0 ] && [ -n "$number" ]; then
  gh issue close "$number" --repo "$GITHUB_REPOSITORY" --comment "Fixed: $message $RUN_URL" || exit 2
fi
exit "$code"
