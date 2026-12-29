---
name: dakiya-utils
description: Use or extend shared utilities in packages/utils including Hlc, Guards, Exception, Chrono, List/Dictionary/Queue/Stack, ID generators, loop/mapLoop, clone, and freeze. Use when writing shared helpers or checking whether a utility already exists before writing custom code.
---

# Dakiya Utils (`@dakiya/utils`)

Reuse existing zero/minimal-dependency primitives from `@dakiya/utils` across `client/` and `server/` instead of reinventing helpers or adding utility packages (like Lodash).

## Package Layout (`packages/utils/src/`)
- `chrono/` — `Chrono` epoch/ISO/date utilities (`Temporal`-backed `now()`, `isoNow()`, `timestampToIso()`, `isoToTimestamp()`).
- `ds/` — `Hlc`, `ArrayList`, `LinkedList`, `List`, `Dictionary`, `Queue`, `Stack`.
- `errors/` — `Exception` with error `code`, `cause` chaining, `Exception.from()`, and `toJson()`.
- `guards/` — `Guards` runtime type-narrowing helpers.
- `tools/` — `getUuid()`, `getShortId()`, `loop`, `mapLoop`, `LoopControl.break`, `getValue()`, `clone()`, `freeze()`, `compareNumber()`, `capitalize()`, `bytesToSize()`.
- `types.ts` — `ObjectOf`, `Func`, `HttpCode`, `PossibleTypes`, `DynamicType`.

## Guardrails
- Always check `@dakiya/utils` before writing a custom type guard, deep cloner, ID generator, or error wrapper.
- Mark pure module-level IIFEs/factories with `/* @__PURE__ */` to preserve tree-shaking (`"sideEffects": false`).
- Keep `packages/utils/` runtime-agnostic (usable in both Node.js 26 and browser/worker environments).
- Mirror `src/` in `packages/utils/test/` using `node:test` and `node:assert/strict`. Run `npm test` and `npm run build` in `packages/utils/` after edits.

## References
- Data structures & `Hlc` API: [references/ds-hlc.md](references/ds-hlc.md)
- Guards, Exception, Chrono & tools API: [references/tools-guards.md](references/tools-guards.md)
