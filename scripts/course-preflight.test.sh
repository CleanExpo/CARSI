#!/usr/bin/env bash
# Tests for scripts/course-preflight.sh (Course Build v2 piece B, AC-10a-e). Mac Mini only: it uses the
# real diskutil, Chromium and Docker for the green state and breaks one condition per leg.
# Run: bash scripts/course-preflight.test.sh
# The log it prints starts with an EVIDENCE line (head sha, host, sha256 of the script and of this test)
# so a saved log can be tied to the exact bytes that produced it. Ends with PREFLIGHT_TEST_PASS.
set -u
REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
PF="$REPO/scripts/course-preflight.sh"
SELF="$REPO/scripts/course-preflight.test.sh"
TMP=$(mktemp -d "${TMPDIR:-/tmp}/course preflight test.XXXXXX")
STUBS="$TMP/stubs"
mkdir -p "$STUBS"
FAILURES=0
LEFTOVERS=""

cleanup() {
  local id
  for id in $LEFTOVERS; do docker rm -f "$id" >/dev/null 2>&1; done
  pkill -f "$STUBS/npm" 2>/dev/null
  rm -rf "$TMP"
}
trap cleanup EXIT

sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
check() { # check <label> <ok 0|1> <detail>
  if [ "$2" -eq 0 ]; then echo "$1"; else echo "FAILED ${1#* }: $3"; FAILURES=$((FAILURES + 1)); fi
}
now_f() { python3 -c 'import time;print(time.time())'; }

echo "EVIDENCE head=$(git -C "$REPO" rev-parse HEAD) host=$(hostname) script_sha256=$(sha "$PF") test_sha256=$(sha "$SELF")"

# A hung program and a docker wrapper that can hang, fail or never get ready for one subcommand.
printf '#!/bin/sh\nexec sleep 600\n' >"$STUBS/hang"
printf '#!/bin/bash\nif [ "${WRAP_HANG:-}" = "$1" ]; then exec sleep 600; fi\nif [ "${WRAP_FAIL:-}" = "$1" ]; then echo "stub failure" >&2; exit 127; fi\nif [ "$1" = exec ] && [ -n "${WRAP_NOTREADY:-}" ]; then exit 1; fi\nexec docker "$@"\n' >"$STUBS/dockerwrap"
printf '#!/bin/sh\nsleep 120\n' >"$STUBS/npm"
chmod +x "$STUBS/hang" "$STUBS/dockerwrap" "$STUBS/npm"
MISSING="$TMP/no such program"
BOUND_11=10 BOUND_12=60 BOUND_13=30 BOUND_14=300 BOUND_15=60 BOUND_16=10

# ---- baseline: every condition holds (also pulls the image once, before the parallel legs)
bash "$PF" >"$TMP/base.out" 2>&1
BASE_RC=$?
check "GREEN all-conditions-baseline" "$BASE_RC" "baseline exit $BASE_RC: $(tail -n 8 "$TMP/base.out")"
[ "$BASE_RC" -eq 0 ] || { cat "$TMP/base.out"; echo "PREFLIGHT_TEST_FAILED baseline"; exit 1; }

# ---- AC-10a: for each condition, one missing and one hung program from the all-hold state, run in parallel
leg() { # leg <name> <code> <env assignments...>
  local name=$1 code=$2
  shift 2
  ( start=$SECONDS; env "$@" bash "$PF" >"$TMP/$name.out" 2>&1; echo "$? $((SECONDS - start))" >"$TMP/$name.res" ) &
}
leg c11-missing 11 CARSI_PF_DISKUTIL="$MISSING"
leg c11-hung 11 CARSI_PF_DISKUTIL="$STUBS/hang"
leg c12-missing 12 CARSI_PF_NODE="$MISSING"
leg c12-hung 12 CARSI_PF_NODE="$STUBS/hang"
leg c13-missing 13 CARSI_PF_DOCKER="$MISSING"
leg c13-hung 13 CARSI_PF_DOCKER="$STUBS/dockerwrap" WRAP_HANG=version
leg c14-missing 14 CARSI_PF_CI_YML="$MISSING"
leg c14-hung 14 CARSI_PF_DOCKER="$STUBS/dockerwrap" WRAP_HANG=image
leg c15-missing 15 CARSI_PF_DOCKER="$STUBS/dockerwrap" WRAP_FAIL=run
leg c15-hung 15 CARSI_PF_DOCKER="$STUBS/dockerwrap" WRAP_HANG=run
leg c16-missing 16 CARSI_PF_PGREP="$MISSING"
leg c16-hung 16 CARSI_PF_PGREP="$STUBS/hang"
wait
for name in c11-missing c11-hung c12-missing c12-hung c13-missing c13-hung c14-missing c14-hung c15-missing c15-hung c16-missing c16-hung; do
  code=${name%%-*}
  code=${code#c}
  read -r rc secs <"$TMP/$name.res"
  bound=$(eval echo "\$BOUND_$code")
  last=$(tail -n 1 "$TMP/$name.out")
  okc=1
  detail="exit $rc after $secs s; output: $(tr '\n' '|' <"$TMP/$name.out")"
  if [ "$rc" -eq "$code" ] && printf '%s' "$last" | grep -q '^not checked:' && grep -q "^FAIL $code " "$TMP/$name.out"; then
    okc=0
    # the failing condition's own time, as the script printed it, stays within its bound plus 5 s
    own=$(sed -n "s/^FAIL $code .*\[\([0-9]*\) s\]\$/\1/p" "$TMP/$name.out")
    if [ -n "$own" ] && [ "$own" -gt $((bound + 5)) ]; then okc=1; detail="condition took $own s, bound $bound s"; fi
  fi
  check "RED $name exits $code" "$okc" "$detail"
done

# ---- AC-10b: HUP and INT during the Postgres wait leave no container of that run
signal_leg() { # signal_leg <HUP|INT>
  local sig=$1 pid i gone
  WRAP_NOTREADY=1 CARSI_PF_DOCKER="$STUBS/dockerwrap" bash "$PF" >"$TMP/sig-$sig.out" 2>&1 &
  pid=$!
  for i in $(seq 1 60); do
    [ -n "$(docker ps -aq --filter "name=^carsi-preflight-pg-$pid\$")" ] && break
    sleep 1
  done
  seen=$(docker ps -aq --filter "name=^carsi-preflight-pg-$pid\$")
  kill -"$sig" "$pid"
  wait "$pid" 2>/dev/null
  gone=$(docker ps -aq --filter label=carsi.preflight=1 --filter "name=^carsi-preflight-pg-$pid\$")
  local okc=1
  [ -n "$seen" ] && [ -z "$gone" ] && okc=0
  check "RED signal-$sig removes its container" "$okc" "container before signal: '$seen', after: '$gone'"
}
signal_leg HUP
signal_leg INT

IMAGE=$(awk '/^[[:space:]]*postgres:[[:space:]]*$/ {p=1; next} p && /^[[:space:]]*image:/ {sub(/^[[:space:]]*image:[[:space:]]*/, ""); print; exit}' "$REPO/.github/workflows/ci.yml")
old=$(docker run -d --name "carsi-preflight-pg-old-$$" --label carsi.preflight=1 -e POSTGRES_PASSWORD=unused "$IMAGE")
LEFTOVERS="$old"
CARSI_PREFLIGHT_MAX_AGE=3600 bash "$PF" >"$TMP/young.out" 2>&1
yrc=$?
survives=$(docker ps -aq --filter "id=$old")
okc=1; [ "$yrc" -eq 0 ] && [ -n "$survives" ] && okc=0
check "GREEN preclean-keeps-young-container" "$okc" "exit $yrc, survives='$survives'"
sleep 2
CARSI_PREFLIGHT_MAX_AGE=0 bash "$PF" >"$TMP/old.out" 2>&1
orc=$?
gone=$(docker ps -aq --filter "id=$old")
okc=1; [ "$orc" -eq 0 ] && [ -z "$gone" ] && grep -q "^pre-clean: removed container ${old:0:12}" "$TMP/old.out" && okc=0
check "RED preclean-removes-and-prints-old-container" "$okc" "exit $orc, still there='$gone', output: $(grep pre-clean "$TMP/old.out")"

# ---- GP-809 ruled round (08/12/2026): a container removal that is not proven is a failure, never exit 0.
# Both legs make `docker rm` fail through the wrapper; the test then removes what was left with the real docker.
own_container() { sed -n 's/^PASS 15 .*container \(carsi-preflight-pg-[0-9]*\),.*/\1/p' "$1"; }
drop() { local id; for id in "$@"; do [ -n "$id" ] && docker rm -f "$id" >/dev/null 2>&1; done; }
CARSI_PREFLIGHT_MAX_AGE=86400 CARSI_PF_DOCKER="$STUBS/dockerwrap" WRAP_FAIL=rm bash "$PF" >"$TMP/rmfail.out" 2>&1
rrc=$?
rname=$(own_container "$TMP/rmfail.out")
rleft=""; [ -n "$rname" ] && rleft=$(docker ps -aq --filter "name=^${rname}\$")
LEFTOVERS="$LEFTOVERS $rleft"
okc=1; [ "$rrc" -eq 17 ] && [ -n "$rleft" ] && grep -q "^FAIL 17 " "$TMP/rmfail.out" && okc=0
check "RED exit-cleanup-not-proven exits 17" "$okc" "exit $rrc, container '$rname' left '$rleft': $(tail -n 4 "$TMP/rmfail.out")"
drop $rleft
old2=$(docker run -d --name "carsi-preflight-pg-old2-$$" --label carsi.preflight=1 -e POSTGRES_PASSWORD=unused "$IMAGE")
LEFTOVERS="$LEFTOVERS $old2"
sleep 2
CARSI_PREFLIGHT_MAX_AGE=0 CARSI_PF_DOCKER="$STUBS/dockerwrap" WRAP_FAIL=rm bash "$PF" >"$TMP/precleanfail.out" 2>&1
prc=$?
still=$(docker ps -aq --filter "id=$old2")
pname=$(own_container "$TMP/precleanfail.out")
[ -n "$pname" ] && drop $(docker ps -aq --filter "name=^${pname}\$")
okc=1; [ "$prc" -eq 15 ] && [ -n "$still" ] && grep -q "^FAIL 15 .*could not remove" "$TMP/precleanfail.out" && okc=0
check "RED preclean-not-proven exits 15" "$okc" "exit $prc, old container still there '$still': $(tail -n 4 "$TMP/precleanfail.out")"
drop $old2

# ---- AC-10c: condition 16 against a fake npm
( cd /tmp && exec bash "$STUBS/npm" ci ) &
NPM_OTHER=$!
sleep 1
bash "$PF" >"$TMP/c16-other.out" 2>&1
rc=$?
kill "$NPM_OTHER" 2>/dev/null; pkill -f "$STUBS/npm" 2>/dev/null
check "GREEN npm-ci-in-another-directory" "$rc" "exit $rc: $(tail -n 4 "$TMP/c16-other.out")"
( cd "$REPO" && exec bash "$STUBS/npm" install ) &
sleep 1
bash "$PF" >"$TMP/c16-install.out" 2>&1
rc=$?
pkill -f "$STUBS/npm" 2>/dev/null
check "GREEN npm-install-in-this-worktree" "$rc" "exit $rc: $(tail -n 4 "$TMP/c16-install.out")"
( cd "$REPO" && exec bash "$STUBS/npm" ci ) &
sleep 1
bash "$PF" >"$TMP/c16-ci.out" 2>&1
rc=$?
pkill -f "$STUBS/npm" 2>/dev/null
okc=1; [ "$rc" -eq 16 ] && grep -q "^FAIL 16 " "$TMP/c16-ci.out" && okc=0
check "RED npm-ci-in-this-worktree exits 16" "$okc" "exit $rc: $(tail -n 4 "$TMP/c16-ci.out")"

# ---- AC-10d: two preflights at once, both green, lifetimes overlap
( s=$(now_f); bash "$PF" >"$TMP/d1.out" 2>&1; echo "$? $s $(now_f)" >"$TMP/d1.res" ) &
( s=$(now_f); bash "$PF" >"$TMP/d2.out" 2>&1; echo "$? $s $(now_f)" >"$TMP/d2.res" ) &
wait
read -r r1 s1 e1 <"$TMP/d1.res"
read -r r2 s2 e2 <"$TMP/d2.res"
overlap=$(python3 -c "print(1 if max($s1,$s2) < min($e1,$e2) else 0)")
okc=1; [ "$r1" -eq 0 ] && [ "$r2" -eq 0 ] && [ "$overlap" = 1 ] && okc=0
check "GREEN two-preflights-together" "$okc" "exits $r1 $r2, windows $s1-$e1 and $s2-$e2"

# ---- AC-10e: one run with no overrides, each probe logged, nothing left behind, no test-only branch
bash "$PF" >"$TMP/real.out" 2>&1
rc=$?
echo "---- real run log (exit $rc)"
cat "$TMP/real.out"
echo "----"
okc=1
if [ "$rc" -eq 0 ] && grep -q '^PASS 11 .*mounted at /' "$TMP/real.out" && grep -qi '^PASS 12 .*chromium [0-9]' "$TMP/real.out" \
  && grep -q '^PASS 13 .*docker server version [0-9]' "$TMP/real.out" && grep -q '^PASS 14 .*digest sha256:' "$TMP/real.out" \
  && grep -q '^PASS 15 .*accepting connections' "$TMP/real.out"; then okc=0; fi
check "GREEN all-conditions" "$okc" "exit $rc, a probe line is missing"
pgname=$(sed -n 's/^PASS 15 .*container \(carsi-preflight-pg-[0-9]*\),.*/\1/p' "$TMP/real.out")
left=$(docker ps -aq --filter "name=^${pgname}\$")
okc=1; [ -n "$pgname" ] && [ -z "$left" ] && okc=0
check "GREEN no-container-left-behind" "$okc" "container '$pgname' left: '$left'"
if grep -Eiq 'test[_-]?(only|mode)|TESTING|CARSI_PF_TEST|PREFLIGHT_TEST' "$PF"; then okc=1; else okc=0; fi
check "GREEN no-test-only-branch" "$okc" "course-preflight.sh mentions a test-only branch"

if [ "$FAILURES" -eq 0 ]; then echo "PREFLIGHT_TEST_PASS"; exit 0; fi
echo "PREFLIGHT_TEST_FAILED $FAILURES"
exit 1
