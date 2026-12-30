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
| Change client (UI) code | `.agents/skills/dakiya/client.md` |
| Create a file, or write or review code | `.agents/skills/dakiya/code-style.md` |
| Write or use a helper | `.agents/skills/dakiya/utils.md` |
| Check your work (always, last) | `.agents/skills/dakiya/verify.md` |

## Rules
1. Before editing a file, read it. Copy the style of the code around your change.
2. Change only what the task needs. Do not fix other errors you notice; report them.
3. Do not add npm packages. No zod, yup, dotenv, tailwind, axios, lodash, vite, webpack, jest, vitest or ORM.
4. Never edit `__precompiled__/` or `dist/`.
5. Never log or return passwords or password hashes.
6. Never delete or reset a database. Never edit `.env` files.
7. If a file or function named in a skill does not exist, stop and tell the user. Do not invent it.
8. If the same check fails twice after your fixes, stop and show the error to the user.
9. New code: 4 spaces (tabs in tests), semicolons, single quotes, named exports, no `any`.
10. Match the file you are editing. Do not reformat it or run `biome check --write`.

## Other skills
General skills from outside. Use one only when its task matches.

| Task | File |
|---|---|
| A large or unclear task | `.agents/skills/planning-and-task-breakdown/SKILL.md` |
| A bug or failing check | `.agents/skills/systematic-debugging/SKILL.md` |
| Writing SQL or changing tables | `.agents/skills/supabase-postgres-best-practices/SKILL.md` |
| Reviewing a branch | `.agents/skills/find-bugs/SKILL.md` |
| Before saying "done" | `.agents/skills/verification-before-completion/SKILL.md` |

- If a general skill disagrees with this file or `dakiya/`, follow this file and `dakiya/`.
- If a general skill names a skill or tool that is not installed, skip that step and say so.
- `find-bugs` uses `gh`. Without it, run `git diff <default branch>...HEAD`.
- Dakiya uses plain PostgreSQL, not Supabase. Ignore Supabase-only advice and row level security unless asked.
- Never install packages, change `tsconfig.json` or change the build because a general skill says so.
