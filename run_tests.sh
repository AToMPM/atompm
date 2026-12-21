#!/bin/bash

#exit on errors
set -e
set -o pipefail

# Parse arguments
#   ./run_tests.sh [--headless | --virtual-display] [tests/NNN_name_test.js] [--testcase "Testcase name"] [--repeat N]
# Without a test file, runs all of them in number order, skips the disabled
# ones, and stops at the first failure. The numbers are spaced out to leave
# room for new tests.
# --virtual-display shows Chrome's window on a virtual screen (needs xvfb and
# ImageMagick) and, if the test fails, keeps a screenshot of that whole screen.
# --testcase runs a single testcase of the given test file (Nightwatch only
# runs that one; tests log in via user_utils.ensure_logged_in in beforeEach).
# --repeat runs the test file N times, keeps the logs and screenshots of each
# failed run under logs/repeat/<test>/run_NN/, and prints a pass/fail table.
#
# Tests 070 and 080 use what test 060 builds, so they continue with the testuser
# that a passed run of 060 left. If another test has replaced it since, 060 runs
# first. After changing 060, or the code it tests, run 060 again yourself.
#
# Several checkouts can run tests at once: each run uses the first free set of
# ports from 8124 (server), 8125 (transformations) and 4444 (chromedriver), then
# 8134, 8135 and 4454, etc. Set ATOMPM_PORT, ATOMPM_MT_PORT and CHROMEDRIVER_PORT
# to choose them. One checkout can only do one run at a time, as its runs share
# users/testuser and logs/.
ARGS=("$@")
HEADLESS=false
VIRTUAL=false
TEST_FILE=""
TESTCASE=""
REPEAT=1

while [ $# -gt 0 ]; do
    case "$1" in
        --headless) HEADLESS=true ;;
        --virtual-display) VIRTUAL=true ;;
        --testcase) TESTCASE="$2"; shift ;;
        --testcase=*) TESTCASE="${1#--testcase=}" ;;
        --repeat) REPEAT="$2"; shift ;;
        --repeat=*) REPEAT="${1#--repeat=}" ;;
        *) TEST_FILE="$1" ;;
    esac
    shift
done

if [ "$HEADLESS" = true ] && [ "$VIRTUAL" = true ]; then
    echo "Use either --headless or --virtual-display."
    exit 2
fi
if [ -n "$TESTCASE" ] && [ -z "$TEST_FILE" ]; then
    echo "--testcase needs a test file, e.g. ./run_tests.sh tests/060_creating_dsl_test.js --testcase \"Create model\""
    exit 2
fi
if ! [[ "$REPEAT" =~ ^[1-9][0-9]*$ ]]; then
    echo "--repeat needs a positive number, got '$REPEAT'"
    exit 2
fi
if [ "$REPEAT" -gt 1 ] && [ -z "$TEST_FILE" ]; then
    echo "--repeat needs a test file, e.g. ./run_tests.sh --headless tests/030_model_test.js --repeat 10"
    exit 2
fi

# start again inside the virtual screen
if [ "$VIRTUAL" = true ] && [ -z "${VIRTUAL_DISPLAY:-}" ]; then
    if ! command -v xvfb-run > /dev/null || ! command -v import > /dev/null; then
        echo "--virtual-display needs xvfb-run and ImageMagick's import (apt install xvfb imagemagick)"
        exit 2
    fi
    VIRTUAL_DISPLAY=1 exec xvfb-run -a --server-args="-screen 0 1920x1200x24" "$0" "${ARGS[@]}"
fi

mode_args=()
[ "$HEADLESS" = true ] && mode_args+=(--headless)
[ "$VIRTUAL" = true ] && mode_args+=(--virtual-display)

if [ -z "$TEST_FILE" ]; then
    trap 'echo; echo "Interrupted."; exit 130' INT
    results=()
    failed=""
    for file in tests/[0-9]*_test.js; do
        if grep -qE "^ *'@disabled': *true" "$file"; then
            results+=("$(printf '%-9s %5s  %s' disabled "" "$file")")
            continue
        fi
        # in GitHub's log, fold each test's output
        [ -n "${GITHUB_ACTIONS:-}" ] && echo "::group::$file"
        echo "##### $file"
        summary="logs/$(basename "$file" .js)_summary.log"
        rm -f -- "$summary"
        start=$SECONDS
        if "$0" "${mode_args[@]}" "$file"; then result=PASS; else result=FAIL; failed="$file"; fi
        [ -n "${GITHUB_ACTIONS:-}" ] && echo "::endgroup::"
        results+=("$(printf '%-9s %4ss  %s' "$result" "$((SECONDS - start))" "$file")")
        [ -z "$failed" ] || break
    done

    # again, as it is in the folded output there
    if [ -n "${GITHUB_ACTIONS:-}" ] && [ -n "$failed" ] && [ -f "$summary" ]; then
        cat "$summary"
    fi
    echo
    echo "=== All tests: $([ -z "$failed" ] && echo PASSED || echo "FAILED, stopped at $failed")"
    printf '%s\n' "${results[@]}"
    [ -z "$failed" ]
    exit
fi

# Derive log prefix from test filename
testname="$(basename "$TEST_FILE" .js)"
logname="${testname}_"

if [ "$REPEAT" -gt 1 ]; then
    run_args=("${mode_args[@]}" "$TEST_FILE")
    [ -n "$TESTCASE" ] && run_args+=(--testcase "$TESTCASE")

    keepdir="logs/repeat/$testname"
    rm -rf -- "$keepdir" "$keepdir.start"
    mkdir -p -- "$keepdir"
    trap 'echo; echo "Interrupted."; exit 130' INT
    results=()
    failures=0
    for ((i = 1; i <= REPEAT; i++)); do
        echo "##### Run $i of $REPEAT: $TEST_FILE"
        start=$SECONDS
        touch "$keepdir.start"
        if "$0" "${run_args[@]}"; then
            result=PASS; kept=""
        else
            result="FAIL ($?)"; failures=$((failures + 1))
            kept="$keepdir/run_$(printf %02d "$i")"
            mkdir -p -- "$kept"
            # only files this run wrote
            find logs -maxdepth 1 -name "${logname}*.log" ! -name "${logname}repeat.log" \
                -newer "$keepdir.start" -exec cp -t "$kept" -- {} +
            [ -d "screenshots/$testname" ] && find "screenshots/$testname" -type f \
                -newer "$keepdir.start" -exec cp -t "$kept" -- {} +
        fi
        error=""
        if [ -n "$kept" ]; then
            error=$(sed -n 's/^error: *//p' "logs/${logname}summary.log")
        fi
        results+=("$(printf '%4d  %-9s %5ss  %s' "$i" "$result" "$((SECONDS - start))" "$kept")${error:+  $error}")
    done

    {
        echo
        echo "=== $TEST_FILE${TESTCASE:+ --testcase \"$TESTCASE\"}: $((REPEAT - failures)) of $REPEAT passed"
        echo " run  result     time  kept logs, error"
        printf '%s\n' "${results[@]}"
    } | tee "logs/${logname}repeat.log"
    rm -f -- "$keepdir.start"
    exit $((failures > 0))
fi

# in the testuser that a passed run of test 060 leaves
built_by_060="users/testuser/.built_by_test_060"
needs_060=false
case "$testname" in 070_transformation_test|080_ecore_toolbar_test) needs_060=true ;; esac
if [ "$needs_060" = true ] && [ ! -f "$built_by_060" ]; then
    echo "$testname uses what test 060 builds: running test 060 first."
    if ! "$0" "${mode_args[@]}" tests/060_creating_dsl_test.js; then
        echo "Test 060 failed, so $testname was not run."
        exit 1
    fi
fi

mkdir -p -- "logs"
mkdir -p -- "screenshots"
nwlog="./logs/${logname}nightwatch.log"

# Nightwatch starts chromedriver on this port but can leave it running, and a
# leftover chromedriver makes the next run's POST /session fail (ECONNRESET).
# Snap's chromedriver can't be killed, so ask it to shut down instead.
port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
stop_chromedriver() {
    port_busy "$CHROMEDRIVER_PORT" || return 0
    curl -s -o /dev/null -m 5 "http://localhost:$CHROMEDRIVER_PORT/shutdown" || true
    for _ in $(seq 25); do
        port_busy "$CHROMEDRIVER_PORT" || return 0
        sleep 0.2
    done
    return 1
}

# One run at a time in this checkout. The locks (fds 8 and 9) are closed for the
# processes started below, so one that outlives the run doesn't hold them.
have_flock=false
if command -v flock > /dev/null; then have_flock=true; fi
exec 9> logs/.run_lock
if [ "$have_flock" = true ] && ! flock -n 9; then
    echo "Another test run is in progress in this checkout."
    exit 1
fi

# Stop servers left by a run of this checkout that was killed. Other AToMPM
# servers (another checkout's, or one you started yourself) are left alone.
pidfile="logs/.run_pids"
if [ -f "$pidfile" ]; then
    while read -r pid; do
        if ps -o args= -p "$pid" 2>/dev/null | grep -qE '^(node httpwsd\.js|.*python.* mt/main\.py)'; then
            echo "Stopping process $pid, left by an earlier run"
            kill "$pid" 2>/dev/null || true
            for _ in $(seq 25); do
                kill -0 "$pid" 2>/dev/null || break
                sleep 0.2
            done
        fi
    done < "$pidfile"
    rm -f -- "$pidfile"
fi

# Use this set of ports if all are free. The lock keeps another checkout's run
# from choosing the same set before this run's servers have started.
claim_ports() {
    local port
    if [ "$have_flock" = true ]; then
        exec 8> "${TMPDIR:-/tmp}/atompm-tests-$(id -u)-$1.lock"
        flock -n 8 || return 1
    fi
    for port in "$@"; do
        if port_busy "$port"; then return 1; fi
    done
    export ATOMPM_PORT=$1 ATOMPM_MT_PORT=$2 CHROMEDRIVER_PORT=$3
}

if [ -n "${ATOMPM_PORT:-}${ATOMPM_MT_PORT:-}${CHROMEDRIVER_PORT:-}" ]; then
    ports=("${ATOMPM_PORT:-8124}" "${ATOMPM_MT_PORT:-8125}" "${CHROMEDRIVER_PORT:-4444}")
    if ! claim_ports "${ports[@]}"; then
        echo "The chosen ports (${ports[*]}) are not all free."
        exit 1
    fi
else
    claimed=false
    for ((i = 0; i < 100; i += 10)); do
        if claim_ports $((8124 + i)) $((8125 + i)) $((4444 + i)); then
            claimed=true
            break
        fi
    done
    if [ "$claimed" = false ]; then
        echo "No free set of ports found (tried 8124, 8125, 4444 and the next 9 sets)."
        exit 1
    fi
fi

# Short summary at the end of a test file's run, so it fits in `tail`:
# result, first failure, screenshots, browser console and server errors.
summarize() {
    local status=$1 f n
    echo
    echo "=== Summary: $TEST_FILE${TESTCASE:+ --testcase \"$TESTCASE\"}"
    if [ "$status" -eq 0 ]; then
        echo "result:      PASSED"
    else
        echo "result:      FAILED (exit $status)"
        # first ✖ in Nightwatch's output, and the "Error location:" after it
        sed 's/\x1b\[[0-9;]*m//g' "$nwlog" | awk '
            /✖/ && !found {
                found = 1
                msg = $0; sub(/^.*✖[[:space:]]*/, "", msg)
                if (msg ~ /^[A-Za-z]*Error$/ || msg == "") {
                    while ((getline line) > 0 && line ~ /^[[:space:]]*$/) {}
                    sub(/^[[:space:]]+/, "", line); msg = msg ": " line
                }
                print "error:       " msg
                next
            }
            found && /Error location:/ {
                getline line; sub(/^[[:space:]]+/, "", line); print "at:          " line; exit
            }
            END { if (!found) print "error:       no assertion failure found; see the output above" }'
    fi

    if [ -d "screenshots/$testname" ]; then
        find "screenshots/$testname" -type f -newer "$runstart" | sed 's/^/screenshot:  /'
    fi

    f="logs/${logname}browser.log"
    if [ -f "$f" ] && [ "$f" -nt "$runstart" ]; then
        n=$(grep -c '\[SEVERE\]' "$f" || true)
        printf '%-13s%s console error(s) (%s)\n' "browser:" "$n" "$f"
        grep '\[SEVERE\]' "$f" | cut -d' ' -f3- | cut -c1-240 | sort | uniq -c | sort -rn | head -3 | sed 's/^ */  /' || true
    fi
    for f in "logs/${logname}node.log" "logs/${logname}python.log"; do
        [ -f "$f" ] || continue
        n=$(grep -ciE 'error|exception|traceback' "$f" || true)
        printf '%-13s%s error line(s) (%s)\n' "$(basename "$f" .log | sed "s/^$logname//"):" "$n" "$f"
        grep -iE 'error|exception|traceback' "$f" | cut -c1-240 | head -3 | sed 's/^/  /' || true
    done
    f="logs/${logname}chromedriver.log"
    if [ "$status" -ne 0 ] && [ -f "$f" ] && [ "$f" -nt "$runstart" ]; then
        printf 'chromedriver: %s\n' "$f ($(du -h "$f" | cut -f1); each command sent to Chrome)"
    fi
    echo "==="
}

cleanup() {
    local status=$?
    # a server that already crashed must not stop the cleanup (set -e)
    if [ -n "${serverpid:-}" ] && ! kill "$serverpid" 2>/dev/null; then
        echo "Server was no longer running (see logs/${logname}node.log)."
    fi
    if [ -n "${mtpid:-}" ] && ! kill "$mtpid" 2>/dev/null; then
        echo "Model transformation server was no longer running (see logs/${logname}python.log)."
    fi
    stop_chromedriver || echo "Warning: port $CHROMEDRIVER_PORT is still in use after the run."
    summarize "$status" | tee "logs/${logname}summary.log"
    # large (about 20 MB for test 060); only needed to debug a failure
    if [ "$status" -eq 0 ]; then
        rm -f -- "logs/${logname}chromedriver.log" "screenshots/$testname/whole_screen.png"
    fi
    if [ "$status" -eq 0 ] && [ "$testname" = 060_creating_dsl_test ] && [ -z "$TESTCASE" ]; then
        touch "$built_by_060"
    fi
    rm -f -- "$runstart" "$pidfile"
}
runstart="logs/.${logname}run_start"
touch "$runstart"

# Run header, at the top of the Nightwatch log
chromedriver_bin="${CHROMEDRIVER_PATH:-$(node -p "require('chromedriver').path" 2>/dev/null)}"
chrome_bin="${CHROME_PATH:-$(command -v google-chrome chromium chromium-browser 2>/dev/null | head -1)}"
{
    echo "=== run_tests.sh $(date -Is)"
    echo "commit:       $(git rev-parse --short HEAD 2>/dev/null)$(git diff --quiet HEAD 2>/dev/null || echo ' (uncommitted changes)')"
    echo "chromedriver: $("$chromedriver_bin" --version 2>/dev/null || echo "not found ($chromedriver_bin)")"
    echo "chrome:       $("$chrome_bin" --version 2>/dev/null || echo "not found ($chrome_bin)")"
    if [ "$testname" = 020_login_test ]; then
        echo "testuser:     none (test 020 signs up)"
    elif [ "$needs_060" = true ]; then
        echo "testuser:     as test 060 left it"
    else
        echo "testuser:     fresh copy of users/(default)"
    fi
    echo "ports:        server $ATOMPM_PORT, transformations $ATOMPM_MT_PORT, chromedriver $CHROMEDRIVER_PORT"
    echo "==="
} | tee "$nwlog"

trap cleanup EXIT

# Start each test file from the users/ CI has: no testuser before test 020,
# which creates it through the sign-up form; for the others, testuser as
# sign-up creates it: a copy of users/(default) plus passwd, the SHA-1 of the
# password 'test'. The run's testuser is left in place to inspect until the
# next run.
if [ "$needs_060" = false ]; then
    rm -rf -- users/testuser
fi
if [ "$needs_060" = false ] && [ "$testname" != 020_login_test ]; then
    cp -r -- 'users/(default)' users/testuser
    printf %s a94a8fe5ccb19ba61c4c0873d391e987982fbbd3 > users/testuser/passwd
fi

#run server
echo "Starting server..."
node httpwsd.js --log=HTTP > "./logs/${logname}node.log" 2>&1 8>&- 9>&- &
serverpid=$!
echo "$serverpid" > "$pidfile"

# wait for server to be ready
echo "Waiting for server to be ready..."
MAX_RETRIES=150
RETRY_COUNT=0
while ! curl -s "http://localhost:$ATOMPM_PORT/favicon.png" > /dev/null; do
    RETRY_COUNT=$((RETRY_COUNT+1))
    if [ $RETRY_COUNT -ge $MAX_RETRIES ]; then
        echo "Server failed to start after 30 seconds"
        kill "$serverpid"
        exit 1
    fi
    sleep 0.2
done
echo "Server is ready."

#check if server is dead
if ! kill -0 "$serverpid"; then
    wait $serverpid
    server_status=$?
    echo "model transformation server failed to start" >> "./logs/${logname}node.log"
    exit $server_status
fi

#run mt script
echo "Starting model transformation script..."
python3 mt/main.py > "./logs/${logname}python.log" 2>&1 8>&- 9>&- &
mtpid=$!
echo "$mtpid" >> "$pidfile"

# wait until it accepts connections on its port (mt/httpd.py), up to 15s
RETRY_COUNT=0
while ! curl -s -o /dev/null -m 1 "http://127.0.0.1:$ATOMPM_MT_PORT/"; do
    RETRY_COUNT=$((RETRY_COUNT+1))
    if [ $RETRY_COUNT -ge 75 ] || ! kill -0 "${mtpid}" 2>/dev/null; then
        break
    fi
    sleep 0.2
done

#ps

#check if model transformer is dead
if ! kill -0 "${mtpid}"; then
    wait ${mtpid}
    mt_status=$?
    echo "model transformation server failed to start" >> "./logs/${logname}python.log"
    exit $mt_status
fi

# Build nightwatch command
echo "Starting tests..."
NW_CMD=(./node_modules/nightwatch/bin/nightwatch)

if [ "$HEADLESS" = true ]; then
    NW_CMD+=(-e run_headless)
elif [ "$VIRTUAL" = true ]; then
    NW_CMD+=(-e run_virtual_display)
fi

if [ -n "$TESTCASE" ]; then
    NW_CMD+=(--test "$TEST_FILE" --testcase "$TESTCASE")
else
    NW_CMD+=("$TEST_FILE")
fi

# Run tests; the EXIT trap stops the server, mt script and chromedriver
"${NW_CMD[@]}" 2>&1 8>&- 9>&- | tee -a "$nwlog" 8>&- 9>&-
echo "Finished!"
