# Client Local-First SQLite Storage (`client/src/storage/`)

- Entry point: `client/src/storage/sqlite/connection.ts` (opens `dakiya-db` via `@op-engineering/op-sqlite` / SQLite WASM for web).
- Client entities are defined in `packages/schemas/src/definitions/client/entities/` and documented in `docs/database-design.txt`:
  - `Profile` (`ProfileSchema`): single JSON document containing `info`, `settings`, `devices`, and `relationships`.
  - `Users` (`ClientUserSchema`): privacy-filtered contact/user records with local relationship flags.
  - `Conversation` (`ClientConversationSchema`): merges conversation metadata with per-user state (`muteUntil`, `pinnedMessageRootIdForMe`, `labelIds`, `clearedAt`, `lastReadMessageId`, `chatPrefs`).
  - `ConversationMembers` (`ClientConversationMemberSchema`): `conversationId`, `userId`, `role`.
  - `Message` (`MessageSchema`) & `MessageReactions` (`MessageReactionSchema`): shared with server schema; tracked by `hlc`.
- All local mutations must generate a fresh `Hlc.generate()` string so they merge deterministically during sync.
