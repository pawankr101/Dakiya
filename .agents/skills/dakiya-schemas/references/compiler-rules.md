# AOT Compiler Audit Rules (`packages/schemas/scripts/compiler.ts`)

`npm run generate` runs `tsx scripts/compiler.ts`, which audits every schema in `SCHEMA_REGISTRY` and emits `src/__precompiled__/validator.ts` (`<SchemaId>Validator`).

## Allowed JSON Schema Keywords
- **Structural:** `type`, `const`, `anyOf`, `allOf`, `properties`, `required`, `items`, `additionalProperties`
- **Annotations:** `$id`, `title`, `description`, `default`, `examples`, `format`, `pattern`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, `maxItems`, `uniqueItems`, `readOnly`
- **Supported `type` values:** `string`, `number`, `boolean`, `object`, `array`  ## Hard Rejections (Build Failures) 1. Registry key does not match `schema.$id` or is not a valid JS identifier.
2. Any keyword outside the allowed lists above (e.g., `oneOf`, `not`, `patternProperties`, `nullable`).
3. `additionalProperties` set to anything other than `false`.
4. `type: 'array'` missing an `items` schema.
5. `RegExp` with flags (e.g., `/abc/i`).
6. Unregistered `format` string (allowed: standard TypeBox `DStringFormat` values + custom `json-string`).

## Generated Validator API
Every registered `<SchemaId>` exports `<SchemaId>Validator: Validator<SchemaRegistry["<SchemaId>"]>`:
- `isValid(data): data is T` — Zero-allocation type guard.
- `validate(data): ValidationResult` — `{ valid: true }` or `{ valid: false, issues }`.
- `deserialize(json): T` — `JSON.parse` + validate; throws `SyntaxError` or `SchemaValidationError`.
- `serialize(data): string` — Validates and emits ONLY declared schema keys (strips unknown keys).
- `getAst(): S` — Lazily parsed JSON Schema AST.
