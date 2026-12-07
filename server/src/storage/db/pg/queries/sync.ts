import { Hlc } from '@dakiya/utils';
import { DB } from '../../../../config';
import type {
    Conversation,
    ConversationMember,
    Message,
    MessageReaction,
    User,
    UserRelationship
} from '../../../../schemas';
import type { DatabaseTables } from '../../../../types';
import { PG } from '../connection';

export interface PullSyncRawData {
    users: User[];
    user_relationships: UserRelationship[];
    conversations: Conversation[];
    conversation_members: ConversationMember[];
    messages: Message[];
    message_reactions: MessageReaction[];
    excludedMessageIds: string[];
    excludedReactionIds: string[];
}

export interface PullSyncResult {
    serverHlc: string;
    rawData: PullSyncRawData;
}

export const pullSyncQuery = async (userId: string, lastHlc?: string): Promise<PullSyncResult> => {
    return PG.sql.begin('ISOLATION LEVEL REPEATABLE READ', async (tx) => {
        const serverHlc = Hlc.generate().toString();

        if (!lastHlc) {
            // ==========================================
            // INITIAL SYNC: Fetch only active, non-deleted, non-excluded records
            // ==========================================
            const boundaryHlc = Hlc.lowerBound(Hlc.now() - DB.syncBoundaryInMS).toString();

            const [
                users,
                user_relationships,
                conversations,
                conversation_members,
                messages,
                message_reactions
            ] = await Promise.all([
                tx<User[]>`
                    SELECT
                        u.id,
                        u.username,
                        u.mobile,
                        CASE
                            WHEN u.id = ${userId} THEN u.email
                            WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                            WHEN us.privacy->>'email' = 'everyone' THEN u.email
                            WHEN us.privacy->>'email' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.email
                            ELSE NULL
                        END AS email,
                        u.name,
                        CASE
                            WHEN u.id = ${userId} THEN u.dob
                            WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                            WHEN us.privacy->>'dob' = 'everyone' THEN u.dob
                            WHEN us.privacy->>'dob' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.dob
                            ELSE NULL
                        END AS dob,
                        u.gender,
                        u.country,
                        u.is_verified,
                        CASE
                            WHEN u.id = ${userId} THEN u.dp
                            WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                            WHEN us.privacy->>'dp' = 'everyone' THEN u.dp
                            WHEN us.privacy->>'dp' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.dp
                            ELSE NULL
                        END AS dp,
                        CASE
                            WHEN u.id = ${userId} THEN u.bio
                            WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                            WHEN us.privacy->>'bio' = 'everyone' THEN u.bio
                            WHEN us.privacy->>'bio' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.bio
                            ELSE NULL
                        END AS bio,
                        u.is_deleted,
                        u.deleted_at,
                        u.created_at,
                        u.updated_at,
                        u.hlc
                    FROM users u
                    LEFT JOIN user_settings us ON us.user_id = u.id
                    LEFT JOIN user_relationships ur_peer
                        ON ur_peer.owner_id = u.id AND ur_peer.user_id = ${userId}
                    WHERE u.is_deleted = false
                        AND (
                            u.id = ${userId}
                            OR EXISTS (SELECT 1 FROM user_relationships ur WHERE ur.owner_id = ${userId} AND ur.user_id = u.id)
                            OR EXISTS (
                                SELECT 1 FROM conversation_members cm_peer
                                JOIN conversation_members cm_me ON cm_peer.conversation_id = cm_me.conversation_id
                                WHERE cm_peer.user_id = u.id AND cm_peer.is_active = true
                                    AND cm_me.user_id = ${userId} AND cm_me.is_active = true
                            )
                        )
                `,
                tx<UserRelationship[]>`
                    SELECT * FROM user_relationships WHERE owner_id = ${userId}
                `,
                tx<Conversation[]>`
                    SELECT c.* FROM conversations c
                    WHERE c.is_deleted = false
                        AND EXISTS (
                            SELECT 1 FROM conversation_members cm
                            WHERE cm.conversation_id = c.id AND cm.user_id = ${userId} AND cm.is_active = true
                        )
                `,
                tx<ConversationMember[]>`
                    SELECT cm.* FROM conversation_members cm
                    WHERE cm.is_active = true
                        AND EXISTS (
                            SELECT 1 FROM conversation_members my_cm
                            WHERE my_cm.conversation_id = cm.conversation_id AND my_cm.user_id = ${userId} AND my_cm.is_active = true
                        )
                `,
                tx<Message[]>`
                    SELECT m.* FROM messages m
                    WHERE m.hlc >= ${boundaryHlc}
                        AND NOT EXISTS (
                            SELECT 1 FROM message_exclusions me
                            WHERE me.message_root_id = m.root_id AND me.deleted_for = ${userId}
                        )
                        AND EXISTS (
                            SELECT 1 FROM conversation_members cm
                            WHERE cm.conversation_id = m.conversation_id
                                AND cm.user_id = ${userId}
                                AND cm.is_active = true
                                AND (cm.cleared_at IS NULL OR m.created_at > cm.cleared_at)
                        )
                `,
                tx<MessageReaction[]>`
                    SELECT mr.* FROM message_reactions mr
                    JOIN messages m ON mr.message_id = m.id
                    WHERE mr.is_deleted = false
                        AND mr.hlc >= ${boundaryHlc}
                        AND NOT EXISTS (
                            SELECT 1 FROM message_exclusions me
                            WHERE me.message_root_id = mr.message_root_id AND me.deleted_for = ${userId}
                        )
                        AND EXISTS (
                            SELECT 1 FROM conversation_members cm
                            WHERE cm.conversation_id = m.conversation_id
                                AND cm.user_id = ${userId}
                                AND cm.is_active = true
                                AND (cm.cleared_at IS NULL OR m.created_at > cm.cleared_at)
                        )
                `
            ]);

            return {
                serverHlc,
                rawData: {
                    users,
                    user_relationships,
                    conversations,
                    conversation_members,
                    messages,
                    message_reactions,
                    excludedMessageIds: [],
                    excludedReactionIds: []
                }
            };
        }

        // ==========================================
        // INCREMENTAL SYNC: Fetch changes & tombstones since lastHlc (with PostgreSQL Multi-Version Concurrency Control (MVCC) lookback)
        // ==========================================
        const lastTs = Hlc.parseHlcString(lastHlc).timestamp;
        const queryHlc = Hlc.lowerBound(lastTs - DB.syncLookBackInMS).toString();

        const [
            users,
            user_relationships,
            conversations,
            conversation_members,
            messages,
            message_reactions,
            excludedMessages,
            excludedReactions
        ] = await Promise.all([
            tx<User[]>`
                SELECT
                    u.id,
                    u.username,
                    u.mobile,
                    CASE
                        WHEN u.id = ${userId} THEN u.email
                        WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                        WHEN us.privacy->>'email' = 'everyone' THEN u.email
                        WHEN us.privacy->>'email' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.email
                        ELSE NULL
                    END AS email,
                    u.name,
                    CASE
                        WHEN u.id = ${userId} THEN u.dob
                        WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                        WHEN us.privacy->>'dob' = 'everyone' THEN u.dob
                        WHEN us.privacy->>'dob' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.dob
                        ELSE NULL
                    END AS dob,
                    u.gender,
                    u.country,
                    u.is_verified,
                    CASE
                        WHEN u.id = ${userId} THEN u.dp
                        WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                        WHEN us.privacy->>'dp' = 'everyone' THEN u.dp
                        WHEN us.privacy->>'dp' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.dp
                        ELSE NULL
                    END AS dp,
                    CASE
                        WHEN u.id = ${userId} THEN u.bio
                        WHEN COALESCE(ur_peer.is_blocked, false) THEN NULL
                        WHEN us.privacy->>'bio' = 'everyone' THEN u.bio
                        WHEN us.privacy->>'bio' = 'contacts' AND COALESCE(ur_peer.is_contact, false) THEN u.bio
                        ELSE NULL
                    END AS bio,
                    u.is_deleted,
                    u.deleted_at,
                    u.created_at,
                    u.updated_at,
                    u.hlc
                FROM users u
                LEFT JOIN user_settings us ON us.user_id = u.id
                LEFT JOIN user_relationships ur_peer
                    ON ur_peer.owner_id = u.id AND ur_peer.user_id = ${userId}
                WHERE (u.hlc >= ${queryHlc} OR us.hlc >= ${queryHlc} OR ur_peer.hlc >= ${queryHlc})
                    AND (
                        u.id = ${userId}
                        OR EXISTS (SELECT 1 FROM user_relationships ur WHERE ur.owner_id = ${userId} AND ur.user_id = u.id)
                        OR EXISTS (
                            SELECT 1 FROM conversation_members cm_peer
                            JOIN conversation_members cm_me ON cm_peer.conversation_id = cm_me.conversation_id
                            WHERE cm_peer.user_id = u.id
                                AND cm_me.user_id = ${userId}
                                AND cm_me.is_active = true
                        )
                    )
            `,
            tx<UserRelationship[]>`
                SELECT * FROM user_relationships
                WHERE owner_id = ${userId} AND hlc >= ${queryHlc}
            `,
            tx<Conversation[]>`
                SELECT c.* FROM conversations c
                WHERE c.hlc >= ${queryHlc}
                    AND EXISTS (
                        SELECT 1 FROM conversation_members cm
                        WHERE cm.conversation_id = c.id
                            AND cm.user_id = ${userId}
                            AND (cm.is_active = true OR c.hlc <= cm.hlc)
                    )
            `,
            tx<ConversationMember[]>`
                SELECT cm.* FROM conversation_members cm
                WHERE cm.hlc >= ${queryHlc}
                    AND EXISTS (
                        SELECT 1 FROM conversation_members my_cm
                        WHERE my_cm.conversation_id = cm.conversation_id
                            AND my_cm.user_id = ${userId}
                            AND (my_cm.is_active = true OR cm.hlc <= my_cm.hlc)
                    )
            `,
            tx<Message[]>`
                SELECT m.* FROM messages m
                WHERE m.hlc >= ${queryHlc}
                    AND NOT EXISTS (
                        SELECT 1 FROM message_exclusions me
                        WHERE me.message_root_id = m.root_id AND me.deleted_for = ${userId}
                    )
                    AND EXISTS (
                        SELECT 1 FROM conversation_members cm
                        WHERE cm.conversation_id = m.conversation_id
                            AND cm.user_id = ${userId}
                            AND (cm.is_active = true OR m.hlc <= cm.hlc)
                            AND (cm.cleared_at IS NULL OR m.created_at > cm.cleared_at)
                    )
            `,
            tx<MessageReaction[]>`
                SELECT mr.* FROM message_reactions mr
                JOIN messages m ON mr.message_id = m.id
                WHERE mr.hlc >= ${queryHlc}
                    AND NOT EXISTS (
                        SELECT 1 FROM message_exclusions me
                        WHERE me.message_root_id = mr.message_root_id AND me.deleted_for = ${userId}
                    )
                    AND EXISTS (
                        SELECT 1 FROM conversation_members cm
                        WHERE cm.conversation_id = m.conversation_id
                            AND cm.user_id = ${userId}
                            AND (cm.is_active = true OR mr.hlc <= cm.hlc)
                            AND (cm.cleared_at IS NULL OR m.created_at > cm.cleared_at)
                    )
            `,
            tx<{ id: string }[]>`
                SELECT m.id FROM messages m
                JOIN message_exclusions me ON me.message_root_id = m.root_id
                WHERE me.deleted_for = ${userId} AND me.hlc >= ${queryHlc}
            `,
            tx<{ id: string }[]>`
                SELECT mr.id FROM message_reactions mr
                JOIN message_exclusions me ON me.message_root_id = mr.message_root_id
                WHERE me.deleted_for = ${userId} AND me.hlc >= ${queryHlc}
            `
        ]);

        return {
            serverHlc,
            rawData: {
                users,
                user_relationships,
                conversations,
                conversation_members,
                messages,
                message_reactions,
                excludedMessageIds: excludedMessages.map((row) => row.id),
                excludedReactionIds: excludedReactions.map((row) => row.id)
            }
        };
    });
};

export const pushSyncQuery = async (_userId: string, _changes: Partial<DatabaseTables>): Promise<void> => {
    await PG.sql.begin(async (_tx) => {
        // Push resolution stub: LWW (Last-Writer-Wins) logic using incoming HLCs
    });
};
