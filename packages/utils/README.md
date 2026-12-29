# 🧰 `@dakiya/utils`

Minimal-dependency, shared TypeScript utility library providing custom data structures, **Hybrid Logical Clocks (HLC)**, standardized error chaining, runtime type guards, and iteration/immutability helpers for both `dakiya-client` and `dakiya-server`.

---

## 📂 Module Overview

```text
packages/utils/
├── src/
│   ├── chrono/     # Date, timestamp, and calendar utilities
│   ├── ds/         # Data structures (ArrayList, LinkedList, Dictionary, Queue, Stack, Hlc)
│   ├── errors/     # Structured Exception class with error chaining and JSON serialization
│   ├── guards/     # Runtime type guards (Guards)
│   ├── tools/      # ID generators, loop/mapLoop, deep clone, recursive freeze, formatting
│   ├── types.ts    # Shared utility types (ObjectOf, Func, HttpCode, PossibleTypes)
│   └── index.ts    # Public barrel export
└── test/           # Unit tests mirroring src/
```

---

## 📦 Key Exports

### 1. Data Structures & Sync (`src/ds/`)
* **`Hlc`** — Hybrid Logical Clock formatted as `<9-char base-36 timestamp>-<4-char base-36 counter>-<15-char clientId>`. Includes monotonic generation (`Hlc.generate()`), remote drift bounds (`maxOffsetTolerance`), `Hlc.parseHlcString()`, `Hlc.setTimestampOffset()`, and `Hlc.lowerBound(timestamp)` for sync range queries.
* **`ArrayList<T>` & `LinkedList<T>`** — Implementations of the `List<T>` interface with `loop` (forward/reverse with early break), `map`, `filter`, `reduce`, `findAndDelete`, `slice`, and `clone`.
* **`Dictionary<T, K>`** — Key-value collection with `size`, `has`, `get`, `set`, `delete`, `loop`, and `clone`.
* **`Queue<T>` & `Stack<T>`** — FIFO and LIFO structures backed by `LinkedList`.

### 2. Error Handling (`src/errors/`)
* **`Exception`** — Extends native `Error` with programmatic `code` (defaults to `'INTERNAL_ERROR'`), nested `cause` chaining, `Exception.from()`, and `toJson()` for structured logging and network transport.

### 3. Type Guards (`src/guards/`)
* **`Guards`** — Runtime type narrowing helpers: `isDefined`, `isUndefined`, `isNull`, `isUndefinedOrNull`, `isDefinedAndNotNull`, `isString`, `isNumber`, `isBoolean`, `isFunction`, `isArray`, `isArrayOf`, `isNotEmptyArray`, `isDate`, and `isHttpCode`.

### 4. Date & Time (`src/chrono/`)
* **`Chrono`** — Epoch and ISO helpers (`now`, `isoNow`, `timestampToIso`, `isoToTimestamp`, `convertToDate`, `convertToTimeStamp`), date comparisons (`isSameDate`, `isToday`), and calendar lists (`getLastNYears`, `getMonthList`, `getWeekDayList`).

### 5. Tools & Identifiers (`src/tools/`)
* **`getUuid(original?)`** — Generates a compact 28-character base-36 unique ID (from UUID v7 + counter + random bytes) or a standard UUID v7 when `original = true`.
* **`getShortId()`** — Generates a 15-character base-36 ID using a custom 2026 epoch, wrapping counter, and Web Crypto randomness.
* **`loop` / `mapLoop` / `LoopControl`** — Unified iteration over arrays (forward/reverse), objects, fixed counts, or infinite loops with `LoopControl.break`.
* **`clone(data, toJson?)`** — Circular-reference-safe deep cloning supporting `Date`, `RegExp`, getters/setters, and `WeakMap` tracking.
* **`freeze(obj)`** — Recursively freezes objects and locks mutating collection methods (`DeepReadonly`).
* **`getValue`, `compareNumber`, `capitalize`, `bytesToSize`** — Safe dot-path property extraction, range/tolerance number comparisons, and formatting utilities.

---

## 📜 Scripts

Run inside `packages/utils/` (or from root with the `utils:` prefix, e.g., `npm run utils:build`):

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm run build` | `rm -rf ./dist && tsc` | Cleans `dist/` and emits TypeScript declaration files (`index.d.ts`). |
| `npm test` | `node --import tsx --test "test/**/*.test.ts"` | Runs unit tests via `node:test`. |
| `npm run coverage` | `node --import tsx --test --experimental-test-coverage ...` | Runs tests with V8 coverage and writes `coverage/lcov.info`. |
````[cite: 1]
