#!/usr/bin/env bash
# Runs one release check and keeps ONE open GitHub issue in step with it.
#   release-alert.sh <key|behind> <issue title>
# Exit codes of the check, and what happens to the issues this watch opened itself:
#   0 fine         closes them
#   1 problem      opens one if there is none
#   2 cannot look  tries three times, then opens a separate "cannot check" issue; leaves the first alone
#   3 on its way   changes nothing (a merge still deploying must never close a real problem)
# Its own issues are found by a hidden marker AND their author, so nobody else's issue is touched.
set -uo pipefail
mode="$1"
title="$2"
here="$(cd "$(dirname "$0")" && pwd)"
bot='github-actions[bot]'

for attempt in 1 2 3; do
  message=$(node "$here/production-deploy-gate.mjs" "$mode")
  code=$?
  echo "$message"
  [ "$code" -ne 2 ] && break
  [ "$attempt" -lt 3 ] && sleep "${RETRY_SECONDS:-60}"
done
text="${message#::error::}"
[ -z "$text" ] && text="The check stopped before it could answer."

[ "$code" -eq 3 ] && exit 0

mine() { # every open issue this watch opened for "$1", one number a line
  gh api --paginate "repos/$GITHUB_REPOSITORY/issues?state=open&creator=$bot&per_page=100" \
    | jq -r --arg m "<!-- carsi-release-watch:$1 -->" --arg bot "$bot" \
      '.[] | select(.pull_request == null and .user.login == $bot and ((.body // "") | contains($m))) | .number'
}
open_one() { # marker, title
  local numbers
  numbers=$(mine "$1") || exit 2
  [ -n "$numbers" ] && return 0
  gh issue create --repo "$GITHUB_REPOSITORY" --title "$2" --assignee "${GITHUB_REPOSITORY%%/*}" --body "$text

Found by the Live Release Watch: $RUN_URL
This issue closes by itself once the check passes.
<!-- carsi-release-watch:$1 -->" || exit 2
}
close_all() { # marker
  local numbers number
  numbers=$(mine "$1") || exit 2
  for number in $numbers; do
    gh issue close "$number" --repo "$GITHUB_REPOSITORY" --comment "Fixed: $text $RUN_URL" || exit 2
  done
}

case "$code" in
  0) close_all "$mode"; close_all "$mode-unreadable" ;;
  1) open_one "$mode" "$title"; close_all "$mode-unreadable" ;;
  *) open_one "$mode-unreadable" "Release watch cannot check: $title" ;;
esac
exit "$code"
