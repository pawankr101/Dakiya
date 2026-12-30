# Utils

Import from `@dakiya/utils`. Before writing a helper, search: `grep -rn "name" packages/utils/src`.

| Need | Use |
|---|---|
| Type check | `Guards.isString`, `isNumber`, `isArray`, `isDefinedAndNotNull` |
| Error | `new Exception(msg, { code })`, `Exception.from(err)` (server API code uses `ApiException`) |
| UUID v7 | `getUuid(true)` |
| 15-char client id | `getShortId()` |
| Time | `Chrono.now()`, `Chrono.isoNow()` |
| Sync clock | `Hlc.generate().toString()`, `Hlc.parseHlcString(s)`, `Hlc.lowerBound(ms)` |
| Copy, freeze | `clone(x)`, `freeze(x)` |
| Loop | `loop(array, (value, index) => {})`, `loop(object, (value, key) => {})` |
| Collections | `ArrayList`, `LinkedList`, `Dictionary`, `Queue`, `Stack` |

## Traps
- `getUuid()` without `true` returns a 28-character id that FAILS `DType.Uuid()`. For any `id` field use `getUuid(true)`.
- `Hlc.generate()` returns an object. Call `.toString()` before saving or sending it.
- `Hlc.init` runs once per process. A second call throws. The server already does it in `services/hlc.ts`.
- Callback order is `(value, index)`. Stop a `loop` with `return LoopControl.break;`.

## Adding a helper
Add it under `packages/utils/src/`, export it from that folder's `index.ts`, keep it working in both Node and the browser, add a test in `packages/utils/test/`.

## Check
`bash .agents/skills/dakiya/scripts/verify.sh utils`
