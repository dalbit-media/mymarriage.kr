import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { purgeSupportData } from "./support";

export const supportConversationIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function recentSupportTurns(database:DatabaseSync, owner:string, id:string) {
  const rows = database.prepare(`
    SELECT t.question, t.answer FROM support_turns t
    JOIN support_conversations c ON c.id=t.conversation_id
    WHERE c.id=? AND c.owner=? AND c.ended_at IS NULL
    ORDER BY t.id DESC LIMIT 3
  `).all(id,owner) as {question:string;answer:string}[];
  return rows;
}

export function recordSupportTurn(database:DatabaseSync, owner:string, id:string, question:string, answer:string, source:"script"|"ai"|"human"|"error") {
  const now = new Date().toISOString();
  database.exec("BEGIN IMMEDIATE");
  try {
    purgeSupportData(database);
    const consent = database.prepare("SELECT enabled FROM support_training_consent WHERE owner = ?").get(owner) as {enabled:number}|undefined;
    if (!consent?.enabled) throw new Error("Support training consent is not active");
    database.prepare("INSERT OR IGNORE INTO support_conversations (id, owner, created_at) VALUES (?, ?, ?)").run(id,owner,now);
    const conversation = database.prepare("SELECT owner, ended_at FROM support_conversations WHERE id = ?").get(id) as {owner:string;ended_at:string|null}|undefined;
    if (!conversation || conversation.owner!==owner || conversation.ended_at) throw new Error("Support conversation is unavailable");
    database.prepare("INSERT INTO support_turns (conversation_id, question, answer, source, created_at) VALUES (?, ?, ?, ?, ?)").run(id,question,answer,source,now);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function supportWeekStart(now = new Date()) {
  const local = new Date(now.getTime()+9*60*60*1000);
  const day = (local.getUTCDay()+6)%7;
  return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-day)-9*60*60*1000);
}

export function supportWeeklyReport(database:DatabaseSync, now = new Date()) {
  const current = supportWeekStart(now).getTime();
  const week = 7*24*60*60*1000;
  return Array.from({length:5},(_,index)=>{
    const start = new Date(current-index*week).toISOString();
    const end = new Date(current+(1-index)*week).toISOString();
    const conversations = database.prepare(`
      SELECT COUNT(*) AS conversations, COUNT(rating) AS rated,
        COALESCE(SUM(rating), 0) AS rating_sum,
        COALESCE(SUM(CASE WHEN rating >= 4 THEN 1 ELSE 0 END), 0) AS positive
      FROM support_conversations WHERE created_at >= ? AND created_at < ?
    `).get(start,end) as {conversations:number;rated:number;rating_sum:number;positive:number};
    const turns = database.prepare(`
      SELECT COUNT(*) AS turns,
        COALESCE(SUM(CASE WHEN source = 'script' THEN 1 ELSE 0 END), 0) AS scripted,
        COALESCE(SUM(CASE WHEN source IN ('human','error') THEN 1 ELSE 0 END), 0) AS unresolved
      FROM support_turns WHERE created_at >= ? AND created_at < ?
    `).get(start,end) as {turns:number;scripted:number;unresolved:number};
    return {start,...conversations,...turns};
  });
}
