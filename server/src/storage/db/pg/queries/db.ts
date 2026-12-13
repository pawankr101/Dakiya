import { Exception } from '@dakiya/utils';
import postgres, { type Sql } from 'postgres';
import { DAKIYA_ENV, DB } from '../../../../config';
import { askForConfirmation } from '../../../../utils';

export const createDbIfNotExists = async () => {
    const { host, port, user, password, database, deleteOldDatabase } = DB;
    const tempConnection = postgres({ host, port, user, password, database: 'postgres', max: 1 });
    try {
        const [dbExists] = await tempConnection`SELECT 1 FROM pg_database WHERE datname = ${database}`;
        if (!dbExists) {
            await tempConnection`CREATE DATABASE ${tempConnection(database)}`;
            console.log(`Database "${database}" created successfully.`);
        } else if (deleteOldDatabase) {
            if (DAKIYA_ENV === 'prod') {
                throw new Exception(
                    'Refusing to drop database when DAKIYA_ENV=prod. Unset DAKIYA_DB_DELETE_OLD_DATABASE.',
                    { code: 'DAKIYA_PG_ERROR' }
                );
            }
            if (!process.stdin.isTTY) {
                throw new Exception(
                    'DAKIYA_DB_DELETE_OLD_DATABASE=true requires an interactive TTY for confirmation.',
                    { code: 'DAKIYA_PG_ERROR' }
                );
            }
            const confirmation = await askForConfirmation({
                question: `\n\u001b[31m  [S] ⚠️ Are you sure you want to delete and recreate the database "${database}"?\n\u001b[31m  [S] This action is irreversible. (yes/no): `,
                expectedAnswer: ['yes', 'y'],
                caseSensitive: false
            });

            if(confirmation) {
                await tempConnection`DROP DATABASE ${tempConnection(database)}`;
                await tempConnection`CREATE DATABASE ${tempConnection(database)}`;
                console.log(`\u001b[34m  [S] Database "${database}" deleted and recreated successfully.`);
            } else {
                console.log(`\n\u001b[31m  [S] 🛑 Database reset aborted. Keeping existing "${database}".`);
            }
        }
    } catch (error) {
        await tempConnection.end();
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    } finally {
        await tempConnection.end();
    }
};

export const initTables = async (connection: Sql) => {
    await createRequiredEnums(connection);

    await createUserTable(connection);
    await createUserSettingsTable(connection);
    await createDevicesTable(connection);
    await createUserRelationshipsTable(connection);

    await createConversationsTable(connection);
    await createConversationMembersTable(connection);

    await createMessagesTable(connection);
    await createMessageExclusionsTable(connection);
    await createMessageReactionsTable(connection);

    await createIndexes(connection);
    await createTriggers(connection);
};
const createRequiredEnums = async (connection: Sql) => {
    try {
        await connection`
            DO $$ BEGIN
                -- 1. User Enums
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gender_enum') THEN
                    CREATE TYPE gender_enum AS ENUM ('male', 'female', 'other');
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'privacy_level_enum') THEN
                    CREATE TYPE privacy_level_enum AS ENUM ('everyone', 'contacts', 'nobody');
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'backup_frequency_enum') THEN
                    CREATE TYPE backup_frequency_enum AS ENUM ('daily', 'weekly', 'monthly');
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_status_enum') THEN
                    CREATE TYPE account_status_enum AS ENUM ('active', 'deactivated', 'deleted');
                END IF;

                -- 2. Device Enums
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'platform_enum') THEN
                    CREATE TYPE platform_enum AS ENUM ('iOS', 'Android', 'Web', 'Desktop');
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'theme_enum') THEN
                    CREATE TYPE theme_enum AS ENUM ('light', 'dark', 'system');
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'font_size_enum') THEN
                    CREATE TYPE font_size_enum AS ENUM ('small', 'medium', 'large');
                END IF;

                -- 3. Conversation Enums
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'conversation_type_enum') THEN
                    CREATE TYPE conversation_type_enum AS ENUM ('direct', 'group', 'channel', 'system', 'self');
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'conversation_member_role_enum') THEN
                    CREATE TYPE conversation_member_role_enum AS ENUM ('member', 'admin', 'owner');
                END IF;

                -- 4. Message Enums
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'message_type_enum') THEN
                    CREATE TYPE message_type_enum AS ENUM ('text', 'image', 'video', 'audio', 'document', 'contact', 'location', 'poll', 'event', 'system', 'delete');
                END IF;
            END $$;
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};

const createUserTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS users (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Public Identifiers
                username VARCHAR(50) UNIQUE NOT NULL,
                mobile VARCHAR(20) UNIQUE NOT NULL,
                email VARCHAR(255) UNIQUE,

                -- Authentication
                password TEXT,

                -- Profile Information (KYC Fields)
                name TEXT,
                dob DATE,
                gender gender_enum,
                country CHAR(2),
                is_verified BOOLEAN DEFAULT FALSE,

                -- Non-KYC Profile Information
                dp TEXT,
                bio TEXT,

                -- Tombstoning
                is_deleted BOOLEAN DEFAULT FALSE,
                deleted_at TIMESTAMPTZ,

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createUserSettingsTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS user_settings (
                id UUID PRIMARY KEY DEFAULT uuidv7(),
                user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,

                -- Localization
                language VARCHAR(10) DEFAULT 'en',
                timezone TEXT DEFAULT 'UTC',

                -- Grouping
                pinned_conversation_id UUID,
                labels JSONB DEFAULT '[]',
                circles JSONB DEFAULT '[]',

                -- Settings (Note: camelCase JSON keys to match schema)
                notifications JSONB DEFAULT '{
                    "email": false
                }',
                privacy JSONB DEFAULT '{
                    "readReceipts": true,
                    "lastSeen": "everyone",
                    "email": "everyone",
                    "dp": "everyone",
                    "dob": "everyone",
                    "bio": "everyone"
                }',
                backup JSONB DEFAULT '{
                    "enabled": false,
                    "backupFrequency": "monthly",
                    "overWifiOnly": true
                }',
                account JSONB DEFAULT '{
                    "accountStatus": "active",
                    "twoFactorAuth": false,
                    "mfa": {},
                    "recoveryCodesHash": []
                }',

                -- Audit & Sync
                last_active_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createDevicesTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS devices (
                id UUID PRIMARY KEY DEFAULT uuidv7(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                -- Device Identifiers
                client_id TEXT UNIQUE NOT NULL,
                device_name TEXT,
                platform platform_enum NOT NULL,
                os_name TEXT,
                app_version TEXT,
                user_agent TEXT,
                ip_address TEXT,
                fcm_token TEXT,
                is_active BOOLEAN DEFAULT TRUE,

                -- Device-Specific Preferences (camelCase JSON keys to match schema)
                chat_prefs JSONB NOT NULL DEFAULT '{
                    "theme": "system",
                    "fontSize": "medium",
                    "mediaAutoDownload": {
                        "photos": true,
                        "videos": true,
                        "audio": true,
                        "documents": true
                    }
                }',
                notification_prefs JSONB NOT NULL DEFAULT '{
                    "enabled": true,
                    "groupNotifications": true,
                    "vibration": true,
                    "sound": true
                }',

                -- Audit & Sync
                last_active_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createUserRelationshipsTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS user_relationships (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Relationship metadata
                owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                -- Relationship status
                is_contact BOOLEAN DEFAULT FALSE,
                is_favorite BOOLEAN DEFAULT FALSE,
                is_blocked BOOLEAN DEFAULT FALSE,

                -- Contact grouping
                circle_ids UUID[] DEFAULT '{}'::uuid[],

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL,

                -- Enforce one relationship record per owner-user pair
                UNIQUE(owner_id, user_id),
                -- Enforces maxItems: 4 constraint
                CHECK (cardinality(circle_ids) <= 4)
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};

const createConversationsTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS conversations (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Conversation Type & Metadata
                type conversation_type_enum NOT NULL,
                metadata JSONB,

                -- Conversation level message pinning
                pinned_message_root_id UUID,

                -- Tomb-stoning (For dropping/archiving whole groups)
                is_deleted BOOLEAN DEFAULT FALSE,
                deleted_at TIMESTAMPTZ,

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL,

                -- Enforce metadata presence based on conversation type
                CHECK (
                    (type IN ('group', 'channel', 'system') AND metadata IS NOT NULL) OR
                    (type IN ('direct', 'self'))
                )
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createConversationMembersTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS conversation_members (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Relational Links
                conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                -- Member Role & Preferences
                role conversation_member_role_enum DEFAULT 'member',
                chat_prefs JSONB DEFAULT '{}',
                mute_until TIMESTAMPTZ,
                pinned_message_root_id UUID,
                label_ids UUID[] DEFAULT '{}'::uuid[],

                -- Member Status
                is_active BOOLEAN DEFAULT TRUE,
                joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                left_at TIMESTAMPTZ,
                cleared_at TIMESTAMPTZ,
                last_read_message_id UUID,
                last_read_at TIMESTAMPTZ,

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL,

                -- Enforce one membership record per conversation-user pair
                UNIQUE(conversation_id, user_id),
                -- Enforces maxItems: 4 constraint
                CHECK (cardinality(label_ids) <= 4)
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};

const createMessagesTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS messages (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Threading & Versioning
                root_id UUID NOT NULL,
                version INTEGER NOT NULL DEFAULT 0,

                -- Relational Links
                conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                sender_id UUID REFERENCES users(id),
                reply_to_message_id UUID REFERENCES messages(id),

                -- Payload
                type message_type_enum NOT NULL,
                content JSONB NOT NULL,

                -- Grouping Engine
                message_group_id UUID,
                message_group_position INTEGER,

                -- Metadata
                is_forwarded BOOLEAN DEFAULT FALSE,

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL,

                -- Prevent duplicate versions in a single message thread
                UNIQUE(root_id, version),

                -- CONSTRAINT 1: sender_id MUST exist unless it is a system message
                CHECK (sender_id IS NOT NULL OR type = 'system'),

                -- CONSTRAINT 2: Grouping fields must either both be null, or both have values
                CHECK ((message_group_id IS NULL) = (message_group_position IS NULL)),

                -- CONSTRAINT 3: Prevent Sync Bombs (Limit JSONB payload to 128KB)
                CHECK (pg_column_size(content) <= 131072)
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createMessageExclusionsTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS message_exclusions (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Tie exclusion to the thread root so edits don't bypass the exclusion
                message_root_id UUID NOT NULL,

                -- Who is the message hidden from?
                deleted_for UUID NOT NULL REFERENCES users(id),

                -- Who performed the action? (Can be the same user, or an admin)
                deleted_by UUID NOT NULL REFERENCES users(id),

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL,

                -- CONSTRAINT: A specific message thread can only be excluded once per target user
                UNIQUE(message_root_id, deleted_for)
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createMessageReactionsTable = async (connection: Sql) => {
    try {
        await connection`
            CREATE TABLE IF NOT EXISTS message_reactions (
                id UUID PRIMARY KEY DEFAULT uuidv7(),

                -- Store root_id for fast thread queries, but do not use a foreign key constraint
                message_root_id UUID NOT NULL,

                -- This handles your referential integrity
                message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                reaction TEXT NOT NULL,

                -- Tomb-stoning for when a user removes their reaction
                is_deleted BOOLEAN DEFAULT FALSE,
                deleted_at TIMESTAMPTZ,

                -- Audit & Sync
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                hlc TEXT NOT NULL,

                -- CONSTRAINT 1: Enforce one reaction record per user per message (supports upserting)
                UNIQUE(message_id, user_id),

                -- CONSTRAINT 2: Prevent malicious payload bloat (e.g., sending a 5MB string as an emoji)
                CHECK (char_length(reaction) > 0 AND char_length(reaction) <= 20)
            );
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};

const createIndexes = async (connection: Sql) => {
    try {
        // ==========================================
        // 1. LOCAL-FIRST SYNC INDEXES`
        // ==========================================
        await connection`CREATE INDEX IF NOT EXISTS idx_users_hlc ON users(hlc);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_user_relationships_hlc ON user_relationships(hlc);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_conversations_hlc ON conversations(hlc);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_conversation_members_hlc ON conversation_members(hlc);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_messages_hlc ON messages(hlc);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_message_exclusions_hlc ON message_exclusions(hlc);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_message_reactions_hlc ON message_reactions(hlc);`;

        // ==========================================
        // 2. COMPOSED SYNC INDEXES (High Performance)
        // ==========================================
        await connection`CREATE INDEX IF NOT EXISTS idx_messages_conv_hlc ON messages(conversation_id, hlc DESC);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_message_exclusions_deleted_for_hlc ON message_exclusions(deleted_for, hlc)`;
        await connection`CREATE INDEX IF NOT EXISTS idx_conversation_members_conv_hlc ON conversation_members(conversation_id, hlc DESC);`;

        // ==========================================
        // 3. THREADING & TRIGGER OPTIMIZATION
        // ==========================================
        await connection`CREATE INDEX IF NOT EXISTS idx_messages_root_id ON messages(root_id);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_message_reactions_root_id ON message_reactions(message_root_id);`;

        // ==========================================
        // 4. FOREIGN KEY INDEXES
        // Prevents full table scans during CASCADE deletes and JOINs
        // ==========================================
        await connection`CREATE INDEX IF NOT EXISTS idx_conversation_members_user_id ON conversation_members(user_id);`;
        await connection`CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON messages(sender_id);`;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_INDEX_ERROR' });
    }
};
const createTriggers = async (connection: Sql) => {
    await createImmutableTombstoneTrigger(connection);
    await createImmutableDeviceStateTrigger(connection);
    await createOwnershipTransferTrigger(connection);
    await createMessageChainTombstoneTrigger(connection);
    await createMessageDeletedForTrigger(connection);
};

/***************** Triggers: Start *****************/

const createImmutableTombstoneTrigger = async (connection: Sql) => {
    try {
        // Step 1: Define the PL/pgSQL function
        await connection`
            CREATE OR REPLACE FUNCTION prevent_undelete_user()
            RETURNS TRIGGER AS $$
            BEGIN
                IF OLD.is_deleted = TRUE AND NEW.is_deleted = FALSE THEN
                    RAISE EXCEPTION 'Immutable Tombstone Violation: Once a user is marked as deleted, it cannot be reversed.';
                END IF;
                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `;

        // Step 2: Attach the trigger to the users table
        await connection`
            DO $$ BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_prevent_user_undelete') THEN
                    CREATE TRIGGER trg_prevent_user_undelete
                    BEFORE UPDATE ON users
                    FOR EACH ROW
                    EXECUTE FUNCTION prevent_undelete_user();
                END IF;
            END $$;
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createImmutableDeviceStateTrigger = async (connection: Sql) => {
    try {
        // Step 1: Define the PL/pgSQL function
        await connection`
            CREATE OR REPLACE FUNCTION prevent_reactivate_device()
            RETURNS TRIGGER AS $$
            BEGIN
                IF OLD.is_active = FALSE AND NEW.is_active = TRUE THEN
                    RAISE EXCEPTION 'Immutable Device State Violation: Once a device is deactivated, it cannot be reactivated.';
                END IF;
                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `;

        // Step 2: Attach the trigger to the devices table
        await connection`
            DO $$ BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_prevent_device_reactivate') THEN
                    CREATE TRIGGER trg_prevent_device_reactivate
                    BEFORE UPDATE OF is_active ON devices
                    FOR EACH ROW
                    EXECUTE FUNCTION prevent_reactivate_device();
                END IF;
            END $$;
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createOwnershipTransferTrigger = async (connection: Sql) => {
    try {
        // Step 1: Define the PL/pgSQL function
        await connection`
            CREATE OR REPLACE FUNCTION handle_owner_departure()
            RETURNS TRIGGER AS $$
            DECLARE
                v_conv_type conversation_type_enum;
                v_new_owner_id UUID;
            BEGIN
                -- Trigger condition: An active owner is leaving or being deactivated
                IF OLD.role = 'owner' AND OLD.is_active = TRUE AND NEW.is_active = FALSE THEN

                    -- Fetch the conversation type (group or channel)
                    SELECT type INTO v_conv_type FROM conversations WHERE id = NEW.conversation_id;

                    -- Rule 1: Look for the longest-serving admin
                    SELECT user_id INTO v_new_owner_id
                    FROM conversation_members
                    WHERE conversation_id = NEW.conversation_id
                        AND is_active = TRUE
                        AND user_id != NEW.user_id
                        AND role = 'admin'
                    ORDER BY joined_at ASC
                    LIMIT 1;

                    -- If an admin is found, promote them and exit
                    IF v_new_owner_id IS NOT NULL THEN
                        UPDATE conversation_members
                        SET role = 'owner', updated_at = CURRENT_TIMESTAMP, hlc = NEW.hlc
                        WHERE conversation_id = NEW.conversation_id AND user_id = v_new_owner_id;

                        RETURN NEW;
                    END IF;

                    -- Rule 2: Fallback behavior based on conversation type
                    IF v_conv_type = 'group' THEN
                        -- Rule 2a: Look for the longest-serving regular member
                        SELECT user_id INTO v_new_owner_id
                        FROM conversation_members
                        WHERE conversation_id = NEW.conversation_id
                            AND is_active = TRUE
                            AND user_id != NEW.user_id
                            AND role = 'member'
                        ORDER BY joined_at ASC
                        LIMIT 1;

                        IF v_new_owner_id IS NOT NULL THEN
                            -- Promote member to owner
                            UPDATE conversation_members
                            SET role = 'owner', updated_at = CURRENT_TIMESTAMP, hlc = NEW.hlc
                            WHERE conversation_id = NEW.conversation_id AND user_id = v_new_owner_id;
                        ELSE
                            -- Rule 2b: Group is completely empty, soft-delete the conversation
                            UPDATE conversations
                            SET is_deleted = TRUE, deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP, hlc = NEW.hlc
                            WHERE id = NEW.conversation_id;
                        END IF;

                    ELSIF v_conv_type = 'channel' THEN
                        -- Rule 3: Channels do not promote regular members. Soft-delete the channel.
                        UPDATE conversations
                        SET is_deleted = TRUE, deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP, hlc = NEW.hlc
                        WHERE id = NEW.conversation_id;
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `;

        // Step 2: Attach the trigger to the conversation_members table
        await connection`
            DO $$ BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_handle_owner_departure') THEN
                    CREATE TRIGGER trg_handle_owner_departure
                    AFTER UPDATE OF is_active ON conversation_members
                    FOR EACH ROW
                    EXECUTE FUNCTION handle_owner_departure();
                END IF;
            END $$;
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createMessageChainTombstoneTrigger = async (connection: Sql) => {
    try {
        // Step 1: Define the PL/pgSQL function
        await connection`
            CREATE OR REPLACE FUNCTION prevent_message_after_delete()
            RETURNS TRIGGER AS $$
            BEGIN
                -- Check if a 'delete' message already exists for this thread (root_id)
                IF EXISTS (
                    SELECT 1 FROM messages
                    WHERE root_id = NEW.root_id AND type = 'delete'
                ) THEN
                    RAISE EXCEPTION 'Immutable Message Chain Violation: A delete tombstone already exists for root_id %.', NEW.root_id;
                END IF;

                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `;

        // Step 2: Attach the trigger to the messages table
        await connection`
            DO $$ BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_prevent_message_after_delete') THEN
                    CREATE TRIGGER trg_prevent_message_after_delete
                    BEFORE INSERT ON messages
                    FOR EACH ROW
                    EXECUTE FUNCTION prevent_message_after_delete();
                END IF;
            END $$;
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};
const createMessageDeletedForTrigger = async (connection: Sql) => {
    try {
        // Step 1: Define the PL/pgSQL function
        await connection`
            CREATE OR REPLACE FUNCTION validate_message_exclusion()
            RETURNS TRIGGER AS $$
            DECLARE
                v_sender_id UUID;
                v_conversation_id UUID;
                v_actor_role TEXT;
                v_target_role TEXT;
                v_actor_level INT;
                v_target_level INT;
            BEGIN
                -- FAST PATH: Self-deletion ("Delete for me")
                IF NEW.deleted_for = NEW.deleted_by THEN
                    RETURN NEW;
                END IF;

                -- MODERATION PATH: Someone is hiding a message from another user

                -- 1. Fetch conversation_id and sender_id
                SELECT sender_id, conversation_id INTO v_sender_id, v_conversation_id
                FROM messages
                WHERE root_id = NEW.message_root_id
                LIMIT 1;

                -- 2. Prevent force-hiding a message from the person who sent it
                IF NEW.deleted_for = v_sender_id THEN
                    RAISE EXCEPTION 'Exclusion Violation: Cannot administratively hide a message from its original sender.';
                END IF;

                -- 3. Fetch roles for both the Actor (deleted_by) and Target (deleted_for)
                SELECT role INTO v_actor_role FROM conversation_members
                WHERE conversation_id = v_conversation_id AND user_id = NEW.deleted_by AND is_active = TRUE;

                SELECT role INTO v_target_role FROM conversation_members
                WHERE conversation_id = v_conversation_id AND user_id = NEW.deleted_for AND is_active = TRUE;

                -- 4. Assign numeric levels for hierarchy comparison (Owner=3, Admin=2, Member=1, None=0)
                v_actor_level := CASE v_actor_role WHEN 'owner' THEN 3 WHEN 'admin' THEN 2 WHEN 'member' THEN 1 ELSE 0 END;
                v_target_level := CASE v_target_role WHEN 'owner' THEN 3 WHEN 'admin' THEN 2 WHEN 'member' THEN 1 ELSE 0 END;

                -- 5. Validate the Actor is at least an Admin
                IF v_actor_level < 2 THEN
                    RAISE EXCEPTION 'Exclusion Violation: Regular members cannot administratively hide messages for others.';
                END IF;

                -- 6. Enforce strict role hierarchy (Actor must outrank Target)
                IF v_actor_level <= v_target_level THEN
                    RAISE EXCEPTION 'Exclusion Violation: Actor role (%) cannot override target role (%).', COALESCE(v_actor_role, 'none'), COALESCE(v_target_role, 'none');
                END IF;

                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `;

        // Step 2: Attach the trigger to the message_exclusions table
        await connection`
            DO $$ BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_validate_message_exclusion') THEN
                    CREATE TRIGGER trg_validate_message_exclusion
                    BEFORE INSERT OR UPDATE ON message_exclusions
                    FOR EACH ROW
                    EXECUTE FUNCTION validate_message_exclusion();
                END IF;
            END $$;
        `;
    } catch (error) {
        throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
    }
};

/***************** Triggers: End *****************/
