# Verify

Run from the repo root. Areas: `utils`, `schemas`, `server`, `client`.
```sh
bash .agents/skills/dakiya/scripts/verify.sh server
```
- `OK`: you are done with that area. This satisfies `verification-before-completion` and `definition-of-done.md` for this repo.
- `NEW PROBLEMS`: your change caused the listed lines. Fix them and run again. Stop after two failed tries and show the user.

Some areas have pre-existing failures recorded in `baseline-<area>.txt`. The script hides those and reports only new ones. Areas without a baseline file are expected to be completely clean. Do not fix pre-existing baseline failures unless asked.

Formatting is not checked: `biome.json` asks for tabs but the code uses 4 spaces. Match the file you are editing and do not run `biome check --write`.

A build does not check types (esbuild skips them), so do not use a build as proof.

After adding a schema also run:
```sh
bash .agents/skills/dakiya/scripts/check-schema.sh NoteBodySchema
```

## Humans only
Record baselines on a clean checkout (only areas with pre-existing failures create a file), then commit any generated `baseline-*.txt` files:
```sh
for a in utils schemas server client; do bash .agents/skills/dakiya/scripts/verify.sh $a --baseline; done
```
An agent must never run `--baseline`: it would hide its own errors.
