import "server-only";

import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

type Database = ReturnType<typeof getDatabase>;

export type ConversationRecord = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  left_by_user_id: string | null;
  left_at: string | null;
  blocked_by_user_id: string | null;
  created_at: string;
  updated_at: string;
};

export function ensureConversation(database: Database, firstUserId: string, secondUserId: string, now = new Date().toISOString()) {
  const [userAId, userBId] = firstUserId < secondUserId ? [firstUserId, secondUserId] : [secondUserId, firstUserId];
  database.prepare(`
    INSERT OR IGNORE INTO conversations (id, user_a_id, user_b_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(randomUUID(), userAId, userBId, now, now);
  const conversation = database.prepare("SELECT * FROM conversations WHERE user_a_id = ? AND user_b_id = ?")
    .get(userAId, userBId) as ConversationRecord | undefined;
  if (!conversation) throw new Error("Could not create conversation");
  database.prepare("INSERT OR IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)")
    .run(conversation.id, userAId, conversation.id, userBId);
  return conversation;
}

export function getConversationForUser(database: Database, conversationId: string, userId: string) {
  return database.prepare(`
    SELECT * FROM conversations
    WHERE id = ? AND (user_a_id = ? OR user_b_id = ?)
  `).get(conversationId, userId, userId) as ConversationRecord | undefined;
}
