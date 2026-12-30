#!/usr/bin/env bash
# Usage: verify.sh <utils|schemas|server|client> [--baseline]
# Reports only problems that are not in the recorded baseline.
cd "$(dirname "$0")/../../../.." || exit 2
here=.agents/skills/dakiya
area=$1
case $area in utils|schemas) dir=packages/$area ;; server|client) dir=$area ;;
  *) echo "Usage: verify.sh <utils|schemas|server|client> [--baseline]"; exit 2 ;; esac

found=$(mktemp); log=$(mktemp); trap 'rm -f "$found" "$log"' EXIT

# step <name> <pattern for problem lines> <command...>
step() {
  local name=$1 pattern=$2; shift 2
  echo "... $name"
  "$@" >"$log" 2>&1; local status=$?
  local lines
  lines=$(sed 's/\x1b\[[0-9;]*m//g' "$log" | grep -E "$pattern" |
    sed -E "s#$PWD/##g; s/\([0-9]+,[0-9]+\)//; s/:[0-9]+:[0-9]+//; s/ \([0-9.]+ms\)//; s/ *━+.*//")
  [ $status -ne 0 ] && [ -z "$lines" ] && lines="command failed: $(tail -n 3 "$log" | tr '\n' ' ')"
  [ -n "$lines" ] && printf '%s\n' "$lines" | sed "s#^#[$name] #" >>"$found"
}

# Other packages are read from dist/, so build them first.
case $area in schemas|server|client) step build-utils 'error' npm run utils:build ;; esac
case $area in server|client) step build-schemas 'error|Error:' npm run schemas:build ;; esac
case $area in utils) step build 'error TS' npm run utils:build ;; schemas) step build 'error|Error:' npm run schemas:build ;; esac
case $area in server|client) step types 'error TS' npx tsc --noEmit -p "$dir/tsconfig.json"
  step lint 'lint/.*━' npx biome lint --config-path=biome.json "$dir/src" ;; esac
step tests '✖|Cannot find|is not defined' npm --prefix "$dir" test

LC_ALL=C sort -o "$found" "$found"
base=$here/baseline-$area.txt
if [ "$2" = "--baseline" ]; then cp "$found" "$base"; echo "Saved $(wc -l <"$base") known problems to $base"; exit 0; fi
[ -f "$base" ] || { echo "WARNING: no baseline, showing every problem."; base=/dev/null; }
new=$(LC_ALL=C comm -23 "$found" <(LC_ALL=C sort "$base"))
if [ -z "$new" ]; then echo "OK: no new problems in $area"; else echo "NEW PROBLEMS in $area:"; echo "$new"; exit 1; fi
