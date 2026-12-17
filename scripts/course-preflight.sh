#!/usr/bin/env bash
# course-preflight: refuse to start a course run the Mac Mini cannot finish. Mac Mini only.
# The only statement of behaviour is spec section 9 "Preflight flow"
# (.claude/done/spm/2026-12-06-course-status-preflight-runbook/spec.md).
# Conditions run in order; the first failure exits with that condition's code:
#   11 Storage Unit mounted   12 Playwright browsers + Chromium   13 Docker answers
#   14 Postgres image pulled  15 throwaway Postgres ready         16 no npm ci in this worktree
# A run whose conditions all held still exits 17 when the removal of its own container is not proven.
# External programs are reached through CARSI_PF_* variables that default to the real program; the
# tests point them at stubs. Nothing else changes with the environment.
set -u

REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
DISKUTIL=${CARSI_PF_DISKUTIL:-diskutil}
NODE=${CARSI_PF_NODE:-node}
DOCKER=${CARSI_PF_DOCKER:-docker}
PGREP=${CARSI_PF_PGREP:-pgrep}
LSOF=${CARSI_PF_LSOF:-lsof}
CI_YML=${CARSI_PF_CI_YML:-$REPO/.github/workflows/ci.yml}
STORAGE_UUID=26197317-E479-4856-A823-11F9999EC1CD
MAX_AGE=${CARSI_PREFLIGHT_MAX_AGE:-600}
PGNAME="carsi-preflight-pg-$$"
CHILD_PIDS=""
CID=""
NOT_CHECKED=""
FINAL_RC=0

bound_of() { case $1 in 11) echo 10 ;; 12) echo 60 ;; 13) echo 30 ;; 14) echo 300 ;; 15) echo 60 ;; 16) echo 10 ;; esac; }
name_of() { case $1 in 11) echo "Storage Unit" ;; 12) echo "Playwright and Chromium" ;; 13) echo "Docker" ;; 14) echo "Postgres image" ;; 15) echo "Throwaway Postgres" ;; 16) echo "npm ci in this worktree" ;; 17) echo "Container cleanup" ;; esac; }

# bounded <seconds> <cmd...>: run the child in its own process group with a watchdog (TERM, then KILL).
# Output lands in BOUNDED_OUT; returns the child's status, or 124 on a timeout (BOUNDED_TIMED_OUT=1).
bounded() {
  local secs=$1 pid wd rc flag
  shift
  BOUNDED_OUT=$(mktemp "${TMPDIR:-/tmp}/carsi-pf-out.XXXXXX")
  flag="$BOUNDED_OUT.timeout"
  BOUNDED_TIMED_OUT=0
  set -m
  "$@" >"$BOUNDED_OUT" 2>&1 </dev/null &
  pid=$!
  set +m
  CHILD_PIDS="$CHILD_PIDS $pid"
  (
    sleep "$secs"
    [ -e "$flag.done" ] && exit 0
    : >"$flag"
    kill -TERM -- "-$pid" 2>/dev/null
    sleep 2
    kill -KILL -- "-$pid" 2>/dev/null
  ) >/dev/null 2>&1 &
  wd=$!
  { wait "$pid"; } 2>/dev/null
  rc=$?
  : >"$flag.done"
  pkill -P "$wd" 2>/dev/null
  kill "$wd" 2>/dev/null
  { wait "$wd"; } 2>/dev/null
  CHILD_PIDS=${CHILD_PIDS/ $pid/}
  rm -f "$flag.done"
  if [ -e "$flag" ]; then
    rm -f "$flag"
    BOUNDED_TIMED_OUT=1
    return 124
  fi
  return "$rc"
}

# probe <seconds> <cmd...>: PROBE_RESULT is present (exit 0), absent (exit 1) or failed (anything else, incl. a timeout).
probe() {
  local secs=$1 rc
  shift
  bounded "$secs" "$@"
  rc=$?
  PROBE_OUT=$(cat "$BOUNDED_OUT" 2>/dev/null)
  rm -f "$BOUNDED_OUT"
  if [ "$rc" -eq 0 ]; then PROBE_RESULT=present
  elif [ "$rc" -eq 1 ] && [ "$BOUNDED_TIMED_OUT" -eq 0 ]; then PROBE_RESULT=absent
  else PROBE_RESULT=failed; fi
  PROBE_RC=$rc
}

COND_START=$SECONDS
pass() { local d=$((SECONDS - COND_START)); COND_START=$SECONDS; echo "PASS $1 $(name_of "$1"): $2 [$d s]"; }
fail() { # fail <code> <reason>
  local d=$((SECONDS - COND_START))
  echo "FAIL $1 $(name_of "$1"): $2 [$d s]"
  local c rest=""
  for c in 11 12 13 14 15 16; do [ "$c" -gt "$1" ] && rest="$rest $c"; done
  NOT_CHECKED=${rest# }
  FINAL_RC=$1
  exit "$1"
}
# Result of a probe that was not clean: say whether it timed out.
why() { # why <code>
  if [ "$BOUNDED_TIMED_OUT" -eq 1 ]; then echo "$(name_of "$1") did not answer within $(bound_of "$1") s"; else echo "exit $PROBE_RC: $(printf '%s' "$PROBE_OUT" | head -n 1 | cut -c1-200)"; fi
}

iso_epoch() { # 2026-12-07T04:17:44.123Z -> epoch seconds, empty on failure
  local t=${1%%.*}
  t=${t%Z}
  date -u -d "${t}Z" +%s 2>/dev/null || date -u -j -f '%Y-%m-%dT%H:%M:%S' "$t" +%s 2>/dev/null
}

# remove_container <id>: returns 0 only when a fresh listing shows the container gone. A failed rm whose
# container has already gone (another preflight removed it) is fine; a listing that fails proves nothing.
remove_container() {
  local left
  "$DOCKER" rm -f "$1" >/dev/null 2>&1
  left=$("$DOCKER" ps -aq --no-trunc --filter "id=$1" 2>/dev/null) || return 1
  [ -z "$left" ]
}

cleanup() {
  local rc=$? c out id unproven=""
  [ "$FINAL_RC" -ne 0 ] && rc=$FINAL_RC
  for c in $CHILD_PIDS; do kill -TERM -- "-$c" 2>/dev/null; done
  if [ -n "$PGNAME" ] && command -v "$DOCKER" >/dev/null 2>&1; then
    if out=$("$DOCKER" ps -aq --filter "name=^${PGNAME}\$" 2>/dev/null); then
      for id in $out; do
        remove_container "$id" || unproven="could not remove container $id ($PGNAME)"
      done
    else
      unproven="could not list containers named $PGNAME, so their removal is not proven"
    fi
  fi
  if [ -n "$unproven" ]; then
    echo "course-preflight: $unproven" >&2
    if [ "$rc" -eq 0 ]; then
      rc=17
      echo "FAIL 17 $(name_of 17): $unproven; remove it with: $DOCKER rm -f $PGNAME"
    fi
  fi
  if [ "$rc" -ne 0 ]; then echo "not checked: ${NOT_CHECKED:-none}"; fi
  exit "$rc"
}
on_signal() { FINAL_RC=$1; NOT_CHECKED="${NOT_CHECKED:-$2}"; exit "$1"; }
trap cleanup EXIT
trap 'on_signal 130 "all after the current condition"' INT
trap 'on_signal 143 "all after the current condition"' TERM
trap 'on_signal 129 "all after the current condition"' HUP

echo "course-preflight at $(date -u +%Y-%m-%dT%H:%M:%SZ) on $(hostname), worktree $REPO"

# ---- 11 Storage Unit mounted
probe "$(bound_of 11)" "$DISKUTIL" info "$STORAGE_UUID"
[ "$PROBE_RESULT" = present ] || fail 11 "$(why 11)"
printf '%s' "$PROBE_OUT" | grep -Eq 'Mounted:[[:space:]]*Yes' || fail 11 "Storage Unit $STORAGE_UUID is not mounted; mount it before building"
mp=$(printf '%s' "$PROBE_OUT" | sed -n 's/^[[:space:]]*Mount Point:[[:space:]]*//p' | head -n 1)
pass 11 "mounted at ${mp:-unknown mount point}"

# ---- 12 Playwright browsers not under /Volumes, Chromium launches
case "${PLAYWRIGHT_BROWSERS_PATH:-}" in /Volumes/*) fail 12 "PLAYWRIGHT_BROWSERS_PATH is under /Volumes (${PLAYWRIGHT_BROWSERS_PATH}); Chromium crashes there" ;; esac
LAUNCH='const {chromium}=require("@playwright/test");(async()=>{const b=await chromium.launch();console.log("chromium "+b.version());await b.close()})().catch(e=>{console.error(String(e.message).split("\n")[0]);process.exit(1)})'
probe "$(bound_of 12)" "$NODE" -e "$LAUNCH"
[ "$PROBE_RESULT" = present ] || fail 12 "$(why 12)"
pass 12 "$(printf '%s' "$PROBE_OUT" | grep -m1 -i chromium || echo 'launched')"

# ---- 13 Docker answers
probe "$(bound_of 13)" "$DOCKER" version --format '{{.Server.Version}}'
[ "$PROBE_RESULT" = present ] || fail 13 "$(why 13)"
pass 13 "docker server version $(printf '%s' "$PROBE_OUT" | head -n 1)"

# ---- 14 one Postgres image in ci.yml, and it is pulled
images=$(awk '/^[[:space:]]*postgres:[[:space:]]*$/ {p=1; next} p && /^[[:space:]]*image:/ {sub(/^[[:space:]]*image:[[:space:]]*/, ""); gsub(/["'"'"']/, ""); print; p=0}' "$CI_YML" 2>/dev/null)
[ -n "$images" ] || fail 14 "no services.postgres.image found in $CI_YML"
distinct=$(printf '%s\n' "$images" | sort -u)
[ "$(printf '%s\n' "$distinct" | wc -l | tr -d ' ')" -eq 1 ] || fail 14 "ci.yml names different Postgres images: $(printf '%s' "$distinct" | tr '\n' ' ')"
IMAGE=$distinct
probe "$(bound_of 14)" "$DOCKER" image inspect "$IMAGE" --format '{{.Id}}'
if [ "$PROBE_RESULT" != present ]; then
  [ "$BOUNDED_TIMED_OUT" -eq 0 ] || fail 14 "$(why 14)"
  probe "$(bound_of 14)" "$DOCKER" pull "$IMAGE"
  [ "$PROBE_RESULT" = present ] || fail 14 "could not pull $IMAGE: $(why 14)"
  probe "$(bound_of 14)" "$DOCKER" image inspect "$IMAGE" --format '{{.Id}}'
  [ "$PROBE_RESULT" = present ] || fail 14 "$IMAGE is still not present after a pull: $(why 14)"
fi
pass 14 "$IMAGE pulled, digest $(printf '%s' "$PROBE_OUT" | head -n 1)"

# ---- 15 throwaway Postgres ready (pre-clean first: only labelled containers older than MAX_AGE)
now=$(date -u +%s)
probe "$(bound_of 15)" "$DOCKER" ps -aq --filter label=carsi.preflight=1
[ "$PROBE_RESULT" != failed ] || fail 15 "could not list preflight containers: $(why 15)"
for id in $PROBE_OUT; do
  probe "$(bound_of 15)" "$DOCKER" inspect -f '{{.Created}}' "$id"
  [ "$PROBE_RESULT" = absent ] && continue # removed by someone else since the listing
  [ "$PROBE_RESULT" = present ] || fail 15 "could not read the age of preflight container $id: $(why 15)"
  created=$(printf '%s' "$PROBE_OUT" | head -n 1)
  born=$(iso_epoch "$created")
  [ -n "$born" ] || fail 15 "could not read the age of preflight container $id: created '$created'"
  age=$((now - born))
  if [ "$age" -gt "$MAX_AGE" ]; then
    remove_container "$id" || fail 15 "could not remove old preflight container $id, age ${age} s; remove it with: $DOCKER rm -f $id"
    echo "pre-clean: removed container $id, age ${age} s"
  fi
done
PASSWORD=$(LC_ALL=C tr -dc 'a-f0-9' </dev/urandom 2>/dev/null | head -c 24)
[ -n "$PASSWORD" ] || fail 15 "could not generate a throwaway password"
probe "$(bound_of 15)" "$DOCKER" run -d --name "$PGNAME" --label carsi.preflight=1 -p 127.0.0.1::5432 -e "POSTGRES_PASSWORD=$PASSWORD" "$IMAGE"
[ "$PROBE_RESULT" = present ] || fail 15 "docker run failed: $(why 15)"
CID=$(printf '%s' "$PROBE_OUT" | tail -n 1)
ready=0
deadline=$((SECONDS + $(bound_of 15)))
while [ "$SECONDS" -lt "$deadline" ]; do
  probe 10 "$DOCKER" exec "$CID" pg_isready -U postgres
  if [ "$PROBE_RESULT" = present ]; then ready=1; break; fi
  sleep 1
done
[ "$ready" -eq 1 ] || fail 15 "Postgres was not ready within $(bound_of 15) s"
pass 15 "container $PGNAME, pg_isready: $(printf '%s' "$PROBE_OUT" | head -n 1)"

# ---- 16 no npm ci running with its cwd inside this worktree
probe "$(bound_of 16)" "$PGREP" -f '(^|/)npm ci( |$)|npm-cli\.js ci( |$)'
[ "$PROBE_RESULT" != failed ] || fail 16 "$(why 16)"
if [ "$PROBE_RESULT" = present ]; then
  for pid in $PROBE_OUT; do
    probe "$(bound_of 16)" "$LSOF" -a -d cwd -p "$pid" -Fn
    [ "$PROBE_RESULT" != failed ] || fail 16 "could not read the working folder of process $pid: $(why 16)"
    cwd=$(printf '%s' "$PROBE_OUT" | sed -n 's/^n//p' | head -n 1)
    case "$cwd" in "$REPO" | "$REPO"/*) fail 16 "an npm ci (pid $pid) is running in this worktree ($cwd); wait for it to finish" ;; esac
  done
fi
pass 16 "no npm ci running in this worktree"
echo "course-preflight: all 6 conditions hold (a pass covers only this moment)"
exit 0
