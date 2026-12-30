# Verify

Run from the repo root. Areas: `utils`, `schemas`, `server`, `client`.
```sh
bash .agents/skills/dakiya/scripts/verify.sh server
```
- `OK`: you are done with that area.
- `NEW PROBLEMS`: your change caused the listed lines. Fix them and run again. Stop after two failed tries and show the user.

Some checks already fail in this repo. The script hides those by comparing with `baseline-<area>.txt`. Do not fix them unless asked.

Formatting is not checked: `biome.json` asks for tabs but the code uses 4 spaces. Match the file you are editing and do not run `biome check --write`.

A build does not check types (esbuild skips them), so do not use a build as proof.

After adding a schema also run:
```sh
bash .agents/skills/dakiya/scripts/check-schema.sh NoteBodySchema
```

## Humans only
Record the baseline on a clean checkout, then commit the files:
```sh
for a in utils schemas server client; do bash .agents/skills/dakiya/scripts/verify.sh $a --baseline; done
```
An agent must never run `--baseline`: it would hide its own errors.
