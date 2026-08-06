import "server-only";

import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type UserRecord = {
  id: string;
  email: string | null;
  phone: string | null;
  authProvider: string;
  createdAt: string;
};

declare global {
  var matchmakerDatabase: DatabaseSync | undefined;
  var matchmakerDatabaseSchemaVersion: number | undefined;
}

const databaseSchemaVersion = 4;

function initializeDatabase(database: DatabaseSync) {
  database.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT,
      auth_provider TEXT NOT NULL,
      provider_account_id TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(auth_provider, provider_account_id)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS oauth_accounts (
      provider TEXT NOT NULL,
      provider_account_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY(provider, provider_account_id)
    );
    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS interests (
      id TEXT PRIMARY KEY,
      sender_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL,
      UNIQUE(sender_user_id, recipient_user_id)
    );
    CREATE INDEX IF NOT EXISTS interests_recipient_created_idx ON interests(recipient_user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS page_daily_views (
      day TEXT NOT NULL,
      path TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(day, path)
    );
    CREATE TABLE IF NOT EXISTS page_presence (
      visitor_id TEXT NOT NULL,
      path TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      PRIMARY KEY(visitor_id, path)
    );
    CREATE INDEX IF NOT EXISTS page_presence_seen_idx ON page_presence(path, last_seen);
    CREATE TABLE IF NOT EXISTS story_stats (
      slug TEXT PRIMARY KEY,
      views INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS story_likes (
      slug TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(slug, actor_id)
    );
    CREATE TABLE IF NOT EXISTS story_comments (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS story_comments_slug_created_idx ON story_comments(slug, created_at DESC);
    CREATE TABLE IF NOT EXISTS story_comment_likes (
      comment_id TEXT NOT NULL REFERENCES story_comments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY(comment_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS story_comment_replies (
      id TEXT PRIMARY KEY,
      comment_id TEXT NOT NULL REFERENCES story_comments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS story_comment_replies_comment_created_idx ON story_comment_replies(comment_id, created_at);
    CREATE TABLE IF NOT EXISTS telemetry_events (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      event TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT '',
      metadata TEXT NOT NULL DEFAULT '{}',
      ip_hash TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS telemetry_events_event_created_idx ON telemetry_events(event, created_at DESC);
    CREATE INDEX IF NOT EXISTS telemetry_events_user_created_idx ON telemetry_events(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS telemetry_events_ip_created_idx ON telemetry_events(ip_hash, created_at DESC);
  `);
  globalThis.matchmakerDatabaseSchemaVersion = databaseSchemaVersion;
}

function openDatabase() {
  const databasePath = process.env.SQLITE_DATABASE_PATH ?? path.join(process.cwd(), "data", "matchmakerdirect.sqlite");
  mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath);
  initializeDatabase(database);
  return database;
}

export function getDatabase() {
  globalThis.matchmakerDatabase ??= openDatabase();
  if (globalThis.matchmakerDatabaseSchemaVersion !== databaseSchemaVersion) initializeDatabase(globalThis.matchmakerDatabase);
  return globalThis.matchmakerDatabase;
}

export function mapUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: row.email ? String(row.email) : null,
    phone: row.phone ? String(row.phone) : null,
    authProvider: String(row.auth_provider),
    createdAt: String(row.created_at),
  };
}