#!/usr/bin/env bash
# CI test gate (#1220).
#
# `turbo run test` cannot be the gate on its own: it reports success when no
# workspace has a `test` script, and CI's turbo filter can skip workspaces.
# This script runs every required suite directly and fails when a suite is
# missing, runs zero tests, or has a failing test.
#
# To add a suite, append "name|directory|pattern" to SUITES. `pnpm run test`
# runs in the directory, and the first number on the last output line matching
# the pattern (an extended regex) is taken as the number of tests that ran.
set -uo pipefail

SUITES=(
  "web|apps/cugetreg|^ℹ tests [0-9]+$"
  "scraper|apps/reg-scraper-py|^Ran [0-9]+ tests? in "
  "api|apps/core|^ +Tests +[0-9]+ "
)

cd "$(dirname "$0")/../.."

log_dir=$(mktemp -d)
trap 'rm -rf "$log_dir"' EXIT

failed=0
rows=()

for suite in "${SUITES[@]}"; do
  IFS='|' read -r name dir pattern <<<"$suite"
  log="$log_dir/$name.log"

  echo "::group::$name ($dir)"
  pnpm --dir "$dir" run test 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}
  echo "::endgroup::"

  count=$(sed -E 's/\x1b\[[0-9;]*m//g' "$log" | grep -E "$pattern" | tail -n 1 | grep -oE '[0-9]+' | head -n 1)

  if [ -n "$count" ] && [ "$count" -eq 0 ]; then
    result="failed: ran zero tests"
  elif [ "$status" -ne 0 ]; then
    result="failed (exit $status): failing tests, or the suite or its test script is missing"
  elif [ -z "$count" ]; then
    result="failed: could not read the test count from the output"
  else
    result="passed"
  fi

  if [ "$result" != "passed" ]; then
    failed=1
    echo "::error title=Test gate::$name suite $result"
  fi
  rows+=("| $name | \`$dir\` | ${count:--} | $result |")
done

{
  echo "### Test gate"
  echo
  echo "| Suite | Directory | Tests | Result |"
  echo "|---|---|---|---|"
  printf '%s\n' "${rows[@]}"
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"

exit "$failed"
