# Data Structures & HLC (`packages/utils/src/ds/`)

## Hybrid Logical Clock (`Hlc`)
String format: `<9-char base-36 ts>-<4-char base-36 counter>-<15-char clientId>` (lexicographically sortable).

- `Hlc.init(clientId, maxOffsetTolerance?, initialState?)` — Call once at startup. `clientId` must be 15 lowercase base-36 chars (`getShortId()`), never `'000000000000000'` (reserved).
- `Hlc.generate(remoteHlc?)` — Generates a monotonic local HLC or merges with a remote `Hlc | string`. Rejects remote drift exceeding `maxOffsetTolerance` (default 24h) with `HLC_REMOTE_DRIFT`.
- `Hlc.parseHlcString(str)` — Parses and validates an HLC string (`HLC_INVALID_STRING` on mismatch).
- `Hlc.lowerBound(timestamp)` — Returns lowest possible HLC for a timestamp without mutating clock state (use for sync range queries).
- `Hlc.setTimestampOffset(offset)` — Adjusts clock offset within tolerance (`ERR_DEVICE_TIME_INACCURATE` if exceeded).

## Collections
- `ArrayList<T>` / `LinkedList<T>` (implement `List<T>`): `size`, `isEmpty()`, `get()`, `getFirst()`, `getLast()`, `add()`, `addOne()`, `insert()`, `insertOne()`, `update()`, `delete()`, `deleteOne()`, `deleteAll()`, `items()`, `loop(reverse?, cb)`, `map()`, `filter()`, `reduce()`, `find()`, `findIndex()`, `findAndDelete()`, `clone()`, `slice()`, iterable via `for..of`.
- `Dictionary<T, K>`: prototype-free (`Object.create(null)`) map with `size`, `isEmpty()`, `has()`, `get()`, `set()`, `delete()`, `deleteAll()`, `keys()`, `items()`, `loop()`, `clone()`.
- `Queue<T>` (FIFO) & `Stack<T>` (LIFO): backed by `LinkedList<T>`.
