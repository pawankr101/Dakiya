# Guards, Exception, Chrono & Tools (`packages/utils/src/`)

## `Guards` (`guards/guards.ts`)
`isDefined`, `isUndefined`, `isNull`, `isUndefinedOrNull`, `isDefinedAndNotNull`, `isString`, `isNumber` (excludes `NaN`), `isBoolean`, `isFunction`, `isArray`, `isArrayOf(type, input)`, `isNotEmptyArray`, `isDate` (excludes Invalid Date), `isHttpCode` (`100..599`).

## `Exception` (`errors/exception.ts`)
- `new Exception(reason, { code?, cause? })` — Defaults `code` to `'INTERNAL_ERROR'`; preserves existing `code` when wrapping another `Exception`.
- `Exception.from(error, options?)` — Returns existing `Exception` unchanged or wraps native `Error`.
- `err.toJson()` — Serializes `{ name, message, code, stack, cause }` for logging/transport.

## `Chrono` (`chrono/chrono.ts`)
- `Chrono.now()` / `Chrono.isoNow()` — Current UTC epoch ms / ISO string via `Temporal.Now.instant()`.
- `Chrono.timestampToIso(ms)` / `Chrono.isoToTimestamp(iso)`
- `Chrono.convertToDate(val)` / `Chrono.convertToTimeStamp(val)`
- `Chrono.isSameDate(a, b)` / `Chrono.isToday(val)`
- `Chrono.getLastNYears(n)` / `Chrono.getMonthList(isShort?)` / `Chrono.getWeekDayList(isShort?)`

## `tools/` (`id.ts`, `iter.ts`, `tools.ts`)
- `getUuid(original = false)` — 28-char base-36 ID by default; standard UUID v7 string when `original = true`.
- `getShortId()` — 15-char base-36 ID (matches `Hlc` `clientId` format).
- `loop(target, cb)` / `loop(arr, true, cb)` — Iterates arrays (forward/reverse), objects, counts, or infinite loops; return `LoopControl.break` to exit early.
- `mapLoop(arr, cb)` — Maps array skipping `undefined` returns; supports `LoopControl.break`.
- `getValue(obj, 'a.b.c', defaultVal?)` — Safe dot-path property lookup.
- `clone(data, toJson = false)` — Circular-safe deep clone (`Date`, `RegExp`, descriptors).
- `freeze(obj)` — Recursive `Object.freeze` + locks `Map`/`Set` mutators (`DeepReadonly<T>`).
- `compareNumber(val, comparator)`, `capitalize(str)`, `bytesToSize(bytes)`.
