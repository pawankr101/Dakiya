# Dakiya: Agent Guide

TypeScript monorepo, Node.js 26, npm workspaces.

| Folder | Contents |
|---|---|
| `packages/utils/` | `@dakiya/utils`: shared helpers |
| `packages/schemas/` | `@dakiya/schemas`: data shapes and compiled validators |
| `server/` | Fastify API, PostgreSQL, NATS |
| `client/` | React 19 app, SCSS Modules, custom esbuild |

## Step 1: read skills before editing
Read the whole file for your task. Before writing new code, also read `code-style.md`.

| Task | File |
|---|---|
| New HTTP endpoint | `.agents/skills/dakiya/add-endpoint.md` |
| New or changed data shape | `.agents/skills/dakiya/schema.md` |
| Change existing server code | `.agents/skills/dakiya/server.md` |
| Write SQL, tables, indexes, triggers, or DB queries | `.agents/skills/dakiya/postgres.md` |
| Change client (UI) code | `.agents/skills/dakiya/client.md` |
| Create a file, or write or review code | `.agents/skills/dakiya/code-style.md` |
| Write or use a helper | `.agents/skills/dakiya/utils.md` |
| Check your work (always, last) | `.agents/skills/dakiya/verify.md` |

## Rules
1. Before editing a file, read it. Copy the style of the code around your change.
2. Change only what the task needs. Do not fix other errors you notice; report them.
3. Do not add npm packages. No zod, yup, dotenv, tailwind, axios, lodash, vite, webpack, jest, vitest or ORM.
4. Never import `@dakiya/schemas` directly in `server/` or `client/` outside `src/schemas/schemas.ts`; always import through `src/schemas`.
5. Never edit `__precompiled__/` or `dist/`.
6. Never log or return passwords or password hashes.
7. Never delete or reset a database. Never edit `.env` files.
8. If a file or function named in a skill does not exist, stop and tell the user. Do not invent it.
9. If the same check fails twice after your fixes, stop and show the error to the user.
10. New code: 4 spaces (tabs in tests), semicolons, single quotes, named exports, no `any`.
11. Match the file you are editing. Do not reformat it or run `biome check --write`.

## Other skills
General skills from outside. Use one only when its task matches.

| Task | File |
|---|---|
| A large or unclear task | `.agents/skills/planning-and-task-breakdown/SKILL.md` |
| A bug or failing check | `.agents/skills/systematic-debugging/SKILL.md` |
| Reviewing a branch | `.agents/skills/find-bugs/SKILL.md` |
| Before saying "done" | `.agents/skills/verification-before-completion/SKILL.md` |

- If a general skill disagrees with this file or `dakiya/`, follow this file and `dakiya/`.
- For `verification-before-completion` and `definition-of-done.md`, `verify.sh` printing `OK` is the completion bar (pre-existing baseline failures and Biome formatting are intentionally excluded).
- If a general skill names a skill or tool that is not installed, skip that step and say so.
- In `systematic-debugging`, ignore `find-polluter.sh` and `condition-based-waiting-example.ts`; run a single test file with `node --import tsx --test <file>` (add `--import ./test/setup.ts` inside `client/`).
- `find-bugs` uses `gh`. Without it, run `git diff <default branch>...HEAD` (and `git diff` for uncommitted changes).
- Never install packages, change `tsconfig.json` or change the build because a general skill says so.
