#!/usr/bin/env bash
# Usage: check-schema.sh <SchemaName>...   Shows where each schema is (not) wired up.
cd "$(dirname "$0")/../../../.." || exit 2
[ $# -gt 0 ] || { echo "Usage: check-schema.sh <SchemaName>..."; exit 2; }
fail=0
for id in "$@"; do
  grep -rqE "export[[:space:]]+const[[:space:]]+${id}\b" packages/schemas/src/definitions || {
    echo "MISSING $id: no 'export const $id' in packages/schemas/src/definitions/"; fail=1;
  }
  grep -qw "$id" packages/schemas/src/core/registry.ts || {
    echo "MISSING $id: not in packages/schemas/src/core/registry.ts"; fail=1;
  }
  if ! grep -rqw "$id" packages/schemas/src/types; then
    echo "NOTE $id: no derived type found in packages/schemas/src/types/"
  fi
  if grep -qw "${id}Validator" server/src/schemas/schemas.ts; then
    echo "$id: registered in server"
  else
    echo "NOTE $id: not in server/src/schemas/schemas.ts (required if a server route uses it)"
  fi
  if grep -qw "${id}Validator" client/src/schemas/schemas.ts; then
    echo "$id: registered in client"
  else
    echo "NOTE $id: not in client/src/schemas/schemas.ts (required if client validates it)"
  fi
done
[ $fail -eq 0 ] && echo "OK: defined and in registry"
exit $fail
