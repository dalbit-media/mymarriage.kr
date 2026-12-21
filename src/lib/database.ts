import "server-only";

import { createHash, randomBytes } from "node:crypto";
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

const databaseSchemaVersion = 17;

export function ensurePartnerPromo(database: DatabaseSync, partnerUserId: string) {
  const existing = database.prepare("SELECT 1 FROM promo_codes WHERE partner_user_id = ? LIMIT 1").get(partnerUserId);
  if (existing) return;
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = `P1${randomBytes(6).toString("hex").toUpperCase()}`;
    const result = database.prepare(`
      INSERT OR IGNORE INTO promo_codes (code, discount_percent, partner_user_id, created_at)
      SELECT ?, 5, ?, ? WHERE NOT EXISTS (SELECT 1 FROM promo_codes WHERE partner_user_id = ?)
    `).run(code, partnerUserId, new Date().toISOString(), partnerUserId);
    if (result.changes || database.prepare("SELECT 1 FROM promo_codes WHERE partner_user_id = ?").get(partnerUserId)) return;
  }
  throw new Error("Unable to generate a unique partner promo code");
}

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
    CREATE TABLE IF NOT EXISTS admin_users (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ad_managers (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );
    INSERT OR IGNORE INTO admin_users (user_id, created_at)
    SELECT id, created_at FROM users
    WHERE NOT EXISTS (SELECT 1 FROM admin_users)
    ORDER BY created_at, id
    LIMIT 1;
    CREATE TRIGGER IF NOT EXISTS users_assign_first_admin
    AFTER INSERT ON users
    WHEN NOT EXISTS (SELECT 1 FROM admin_users)
    BEGIN
      INSERT INTO admin_users (user_id, created_at) VALUES (NEW.id, NEW.created_at);
    END;
    CREATE TABLE IF NOT EXISTS runtime_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by TEXT REFERENCES admin_users(user_id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS support_knowledge (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      keywords TEXT NOT NULL,
      answer TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS support_feedback (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS support_feedback_created_idx ON support_feedback(created_at);
    CREATE TABLE IF NOT EXISTS support_training_consent (
      owner TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS support_conversations (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      created_at TEXT NOT NULL,
      ended_at TEXT,
      rating INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5 AND typeof(rating) = 'integer'))
    );
    CREATE INDEX IF NOT EXISTS support_conversations_owner_idx ON support_conversations(owner);
    CREATE INDEX IF NOT EXISTS support_conversations_created_idx ON support_conversations(created_at);
    CREATE TABLE IF NOT EXISTS support_turns (
      id INTEGER PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES support_conversations(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('script','ai','human','error')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS support_turns_conversation_idx ON support_turns(conversation_id);
    CREATE TABLE IF NOT EXISTS support_usage (
      subject TEXT NOT NULL,
      day TEXT NOT NULL,
      count INTEGER NOT NULL CHECK (count >= 0),
      PRIMARY KEY (subject, day)
    );
    CREATE TABLE IF NOT EXISTS support_ai_usage (
      day TEXT PRIMARY KEY,
      count INTEGER NOT NULL CHECK (count >= 0)
    );
    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT REFERENCES admin_users(user_id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON admin_audit_log(created_at DESC);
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
    CREATE TABLE IF NOT EXISTS partners (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL UNIQUE,
      commission_percent INTEGER NOT NULL DEFAULT 10 CHECK (commission_percent BETWEEN 10 AND 100 AND typeof(commission_percent) = 'integer'),
      commission_fraction_quarters INTEGER NOT NULL DEFAULT 0 CHECK (typeof(commission_fraction_quarters) = 'integer' AND commission_fraction_quarters BETWEEN 0 AND 3 AND (commission_percent < 100 OR commission_fraction_quarters = 0)),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS referral_visits (
      token TEXT PRIMARY KEY,
      partner_user_id TEXT NOT NULL REFERENCES partners(user_id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS referral_visits_expires_idx ON referral_visits(expires_at);
    CREATE TABLE IF NOT EXISTS referrals (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      partner_user_id TEXT NOT NULL REFERENCES partners(user_id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      CHECK (user_id <> partner_user_id)
    );
    CREATE INDEX IF NOT EXISTS referrals_partner_created_idx ON referrals(partner_user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS payment_customers (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      customer_key TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      partner_user_id TEXT REFERENCES partners(user_id) ON DELETE SET NULL,
      plan_id TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
      payment_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      paid_at TEXT
    );
    CREATE INDEX IF NOT EXISTS payments_user_created_idx ON payments(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      discount_percent INTEGER NOT NULL CHECK (typeof(discount_percent) = 'integer' AND discount_percent BETWEEN 1 AND 99),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      partner_user_id TEXT REFERENCES partners(user_id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payment_promotions (
      payment_id TEXT PRIMARY KEY REFERENCES payments(id) ON DELETE CASCADE,
      code TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE RESTRICT,
      original_amount INTEGER NOT NULL CHECK (original_amount > 0),
      discount_amount INTEGER NOT NULL CHECK (discount_amount > 0 AND discount_amount < original_amount),
      discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 99)
    );
    CREATE INDEX IF NOT EXISTS payment_promotions_code_idx ON payment_promotions(code);
    CREATE TABLE IF NOT EXISTS memberships (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS commission_payouts (
      id TEXT PRIMARY KEY,
      partner_user_id TEXT NOT NULL REFERENCES partners(user_id) ON DELETE RESTRICT,
      amount INTEGER NOT NULL CHECK (amount > 0),
      reference TEXT NOT NULL DEFAULT '',
      paid_by TEXT REFERENCES admin_users(user_id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS commission_payouts_partner_created_idx ON commission_payouts(partner_user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS partner_commissions (
      payment_id TEXT PRIMARY KEY REFERENCES payments(id) ON DELETE CASCADE,
      partner_user_id TEXT NOT NULL REFERENCES partners(user_id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'pending',
      payout_id TEXT REFERENCES commission_payouts(id) ON DELETE SET NULL,
      paid_at TEXT,
      created_at TEXT NOT NULL,
      reversed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS partner_commissions_partner_created_idx ON partner_commissions(partner_user_id, created_at DESC);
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
    CREATE TABLE IF NOT EXISTS profile_saves (
      profile_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      saver_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (profile_user_id, saver_user_id),
      CHECK (profile_user_id <> saver_user_id)
    );
    CREATE INDEX IF NOT EXISTS profile_saves_profile_created_idx ON profile_saves(profile_user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS profile_photo_views (
      profile_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      photo_key TEXT NOT NULL,
      day TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (profile_user_id, viewer_user_id, photo_key, day),
      CHECK (profile_user_id <> viewer_user_id)
    );
    CREATE INDEX IF NOT EXISTS profile_photo_views_profile_day_idx ON profile_photo_views(profile_user_id, day);
    CREATE TABLE IF NOT EXISTS profile_likes (
      sender_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      photo_key TEXT NOT NULL,
      photo_index INTEGER NOT NULL CHECK (photo_index >= 0),
      created_at TEXT NOT NULL,
      PRIMARY KEY (sender_user_id, recipient_user_id, photo_key),
      CHECK (sender_user_id <> recipient_user_id)
    );
    CREATE INDEX IF NOT EXISTS profile_likes_recipient_created_idx ON profile_likes(recipient_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS profile_likes_sender_recipient_idx ON profile_likes(sender_user_id, recipient_user_id);
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_b_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      left_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      left_at TEXT,
      blocked_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (user_a_id, user_b_id),
      CHECK (user_a_id < user_b_id),
      CHECK ((left_by_user_id IS NULL) = (left_at IS NULL))
    );
    CREATE INDEX IF NOT EXISTS conversations_user_a_updated_idx ON conversations(user_a_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS conversations_user_b_updated_idx ON conversations(user_b_id, updated_at DESC);
    CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_read_at TEXT,
      PRIMARY KEY (conversation_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS conversation_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS conversation_messages_created_idx ON conversation_messages(conversation_id, created_at DESC, id DESC);
    CREATE TABLE IF NOT EXISTS conversation_reports (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reported_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'inappropriate', 'impersonation', 'other')),
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'actioned', 'dismissed')),
      created_at TEXT NOT NULL,
      UNIQUE (conversation_id, reporter_user_id),
      CHECK (reporter_user_id <> reported_user_id)
    );
    CREATE INDEX IF NOT EXISTS conversation_reports_status_created_idx ON conversation_reports(status, created_at DESC);
    INSERT OR IGNORE INTO conversations (id, user_a_id, user_b_id, created_at, updated_at)
    SELECT 'interest_' || id,
           CASE WHEN sender_user_id < recipient_user_id THEN sender_user_id ELSE recipient_user_id END,
           CASE WHEN sender_user_id < recipient_user_id THEN recipient_user_id ELSE sender_user_id END,
           created_at, created_at
    FROM interests
    WHERE status = 'accepted' AND sender_user_id <> recipient_user_id;
    INSERT OR IGNORE INTO conversation_members (conversation_id, user_id)
    SELECT id, user_a_id FROM conversations
    UNION ALL
    SELECT id, user_b_id FROM conversations;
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
  const photoViewColumns = database.prepare("PRAGMA table_info(profile_photo_views)").all() as { name: string }[];
  if (!photoViewColumns.some(({ name }) => name === "photo_key")) {
    const legacyViews = database.prepare("SELECT profile_user_id, viewer_user_id, photo_index, day, created_at FROM profile_photo_views").all() as { profile_user_id: string; viewer_user_id: string; photo_index: number; day: string; created_at: string }[];
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(`
        DROP INDEX IF EXISTS profile_photo_views_profile_day_idx;
        ALTER TABLE profile_photo_views RENAME TO profile_photo_views_legacy;
        CREATE TABLE profile_photo_views (
          profile_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          photo_key TEXT NOT NULL,
          day TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (profile_user_id, viewer_user_id, photo_key, day),
          CHECK (profile_user_id <> viewer_user_id)
        );
        CREATE INDEX profile_photo_views_profile_day_idx ON profile_photo_views(profile_user_id, day);
      `);
      const readProfile = database.prepare("SELECT data FROM profiles WHERE user_id = ?");
      const insertView = database.prepare(`
        INSERT OR IGNORE INTO profile_photo_views (profile_user_id, viewer_user_id, photo_key, day, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const view of legacyViews) {
        const row = readProfile.get(view.profile_user_id) as { data: string } | undefined;
        if (!row) continue;
        const data = JSON.parse(row.data) as { photos?: unknown };
        const photo = Array.isArray(data.photos) ? data.photos[view.photo_index] : undefined;
        if (typeof photo !== "string" || !photo) continue;
        insertView.run(view.profile_user_id, view.viewer_user_id, createHash("sha256").update(photo).digest("hex"), view.day, view.created_at);
      }
      database.exec("DROP TABLE profile_photo_views_legacy; COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
  const partnerColumns = database.prepare("PRAGMA table_info(partners)").all() as { name: string }[];
  if (!partnerColumns.some(({ name }) => name === "commission_percent")) database.exec("ALTER TABLE partners ADD COLUMN commission_percent INTEGER NOT NULL DEFAULT 10 CHECK (commission_percent BETWEEN 10 AND 100 AND typeof(commission_percent) = 'integer')");
  if (!partnerColumns.some(({ name }) => name === "commission_fraction_quarters")) database.exec("ALTER TABLE partners ADD COLUMN commission_fraction_quarters INTEGER NOT NULL DEFAULT 0 CHECK (typeof(commission_fraction_quarters) = 'integer' AND commission_fraction_quarters BETWEEN 0 AND 3 AND (commission_percent < 100 OR commission_fraction_quarters = 0))");
  const promoColumns = database.prepare("PRAGMA table_info(promo_codes)").all() as { name: string }[];
  if (!promoColumns.some(({ name }) => name === "partner_user_id")) database.exec("ALTER TABLE promo_codes ADD COLUMN partner_user_id TEXT REFERENCES partners(user_id) ON DELETE SET NULL");
  database.exec("CREATE INDEX IF NOT EXISTS promo_codes_partner_idx ON promo_codes(partner_user_id)");
  const partnersWithoutPromo = database.prepare("SELECT user_id FROM partners WHERE NOT EXISTS (SELECT 1 FROM promo_codes WHERE partner_user_id = partners.user_id)").all() as { user_id: string }[];
  for (const partner of partnersWithoutPromo) ensurePartnerPromo(database, partner.user_id);
  const commissionColumns = database.prepare("PRAGMA table_info(partner_commissions)").all() as { name: string }[];
  if (!commissionColumns.some(({ name }) => name === "status")) database.exec("ALTER TABLE partner_commissions ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'");
  if (!commissionColumns.some(({ name }) => name === "payout_id")) database.exec("ALTER TABLE partner_commissions ADD COLUMN payout_id TEXT REFERENCES commission_payouts(id) ON DELETE SET NULL");
  if (!commissionColumns.some(({ name }) => name === "paid_at")) database.exec("ALTER TABLE partner_commissions ADD COLUMN paid_at TEXT");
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