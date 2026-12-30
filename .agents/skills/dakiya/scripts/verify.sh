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

# Enforce that @dakiya/schemas is only imported inside src/schemas/schemas.ts
check_schema_imports() {
  local matches
  matches=$(grep -rE "(from[[:space:]]+|import\([[:space:]]*)['\"]@dakiya/schemas(['\"/])" "$1/src" |
    grep -v "^$1/src/schemas/schemas\.ts:" || true)
  if [ -n "$matches" ]; then
    printf '%s\n' "$matches"
    return 1
  fi
}

# Other packages are read from dist/, so build them first.
case $area in schemas|server|client) step build-utils 'error TS' npm run utils:build ;; esac
case $area in server|client) step build-schemas 'error|Error:' npm run schemas:build ;; esac
case $area in utils) step build 'error TS' npm run utils:build ;; schemas) step build 'error|Error:' npm run schemas:build ;; esac
case $area in server|client) step types 'error TS' npx tsc --noEmit -p "$dir/tsconfig.json"
  step lint 'lint/.*━' npx biome lint --config-path=biome.json "$dir/src"
  step schema-imports '@dakiya/schemas' check_schema_imports "$dir" ;; esac
if [ -d "$dir/test" ]; then
  step tests '✖|Cannot find|is not defined' npm --prefix "$dir" test
else
  echo "... tests (skipped: no $dir/test)"
fi

LC_ALL=C sort -o "$found" "$found"
base=$here/baseline-$area.txt
if [ "$2" = "--baseline" ]; then
  if [ -s "$found" ]; then
    cp "$found" "$base"
    echo "Saved $(wc -l <"$base") known problems to $base"
  else
    rm -f "$base"
    echo "$area is clean; no baseline needed."
  fi
  exit 0
fi

[ -f "$base" ] || base=/dev/null
new=$(LC_ALL=C comm -23 "$found" <(LC_ALL=C sort "$base"))
if [ -z "$new" ]; then echo "OK: no new problems in $area"; else echo "NEW PROBLEMS in $area:"; echo "$new"; exit 1; fi
