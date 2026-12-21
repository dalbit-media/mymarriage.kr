import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import nextServer from "next/server.js";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(path, imports = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    if (id === "server-only") return {};
    return id in imports ? imports[id] : require(id);
  }, compiled, compiled.exports);
  return compiled.exports;
}

test("legacy rates migrate without changing commissions; approved quarter rates apply to new payments", async () => {
  const db = new DatabaseSync(":memory:");
  const previousDatabase = globalThis.matchmakerDatabase;
  const previousVersion = globalThis.matchmakerDatabaseSchemaVersion;
  const previousFetch = globalThis.fetch;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    db.exec(`
      INSERT INTO users (id, auth_provider, created_at) VALUES ('partner', 'test', '2025-01-01'), ('client', 'test', '2025-01-01');
      INSERT INTO partners (user_id, code, commission_percent, created_at) VALUES ('partner', 'CODE', 18, '2025-01-01');
      INSERT INTO payments (id, order_id, user_id, partner_user_id, plan_id, amount, status, payment_key, created_at, updated_at)
        VALUES ('old', 'old-order', 'client', 'partner', '1month', 49000, 'paid', 'old-key', '2025-01-01', '2025-01-01');
      INSERT INTO partner_commissions (payment_id, partner_user_id, amount, created_at) VALUES ('old', 'partner', 8820, '2025-01-01');
      ALTER TABLE partners DROP COLUMN commission_fraction_quarters;
    `);
    globalThis.matchmakerDatabaseSchemaVersion = 12;
    database.getDatabase();
    assert.deepEqual({ ...db.prepare("SELECT commission_percent, commission_fraction_quarters FROM partners WHERE user_id = 'partner'").get() },
      { commission_percent: 18, commission_fraction_quarters: 0 });
    assert.equal(db.prepare("SELECT amount FROM partner_commissions WHERE payment_id = 'old'").get().amount, 8820);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    globalThis.matchmakerDatabaseSchemaVersion = 12;
    database.getDatabase();
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);

    const plans = load("../src/lib/payment-plans.ts");
    const actions = [];
    const adminRoute = load("../src/app/api/admin/partners/commission/route.ts", {
      "next/server": nextServer,
      "../../../../../lib/database": database,
      "../../../../../lib/payment-plans": plans,
      "../../../../../lib/admin": { isAdmin: () => true, recordAdminAction: (...args) => actions.push(args) },
      "../../../../../lib/session": { getCurrentUser: async () => ({ id: "partner" }) },
    });
    const patch = commissionPercent => adminRoute.PATCH(new Request("http://example.test/api/admin/partners/commission", {
      method: "PATCH", headers: { origin: "http://example.test", "content-type": "application/json" },
      body: JSON.stringify({ partnerUserId: "partner", commissionPercent }),
    }));
    for (const rate of [10, 10.25, 99.75, 100, 10.25]) {
      assert.equal((await patch(rate)).status, 200);
      const row = db.prepare("SELECT commission_percent, commission_fraction_quarters FROM partners WHERE user_id = 'partner'").get();
      assert.equal(row.commission_percent + row.commission_fraction_quarters / 4, rate);
    }
    assert.deepEqual(actions[1][4], { previousPercent: 10, commissionPercent: 10.25 });
    for (const rate of [9.75, 10.1, 10.125, 100.25, "10.25", null]) {
      assert.equal((await patch(rate)).status, 400);
    }
    assert.throws(() => db.prepare("UPDATE partners SET commission_percent = 100 WHERE user_id = 'partner'").run());
    assert.throws(() => db.prepare("UPDATE partners SET commission_fraction_quarters = 4 WHERE user_id = 'partner'").run());

    db.prepare(`INSERT INTO payments (id, order_id, user_id, partner_user_id, plan_id, amount, created_at, updated_at)
      VALUES ('new', 'new-order', 'client', 'partner', '1month', 49000, '2025-01-01', '2025-01-01')`).run();
    let confirmations = 0;
    globalThis.fetch = async () => {
      confirmations++;
      return Response.json({ paymentKey: "new-key", orderId: "new-order", totalAmount: 49000, status: "DONE" });
    };
    const paymentRoute = load("../src/app/api/payments/confirm/route.ts", {
      "next/server": nextServer,
      "../../../../lib/database": database,
      "../../../../lib/payment-plans": plans,
      "../../../../lib/membership": { getMembershipStatus: () => ({ expiresAt: "future" }) },
      "../../../../lib/mutation-request": load("../src/lib/mutation-request.ts"),
      "../../../../lib/runtime-settings": { getRuntimeSetting: () => "test-secret" },
      "../../../../lib/session": { getCurrentUser: async () => ({ id: "client" }) },
    });
    const confirm = () => paymentRoute.POST(new Request("http://example.test/api/payments/confirm", {
      method: "POST", headers: { origin: "http://example.test", "content-type": "application/json" },
      body: JSON.stringify({ paymentKey: "new-key", orderId: "new-order", amount: 49000 }),
    }));
    assert.equal((await confirm()).status, 200);
    assert.equal((await confirm()).status, 200);
    assert.equal(confirmations, 1);
    assert.equal(db.prepare("SELECT amount FROM partner_commissions WHERE payment_id = 'new'").get().amount, 5022);
    assert.equal(db.prepare("SELECT amount FROM partner_commissions WHERE payment_id = 'old'").get().amount, 8820);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM partner_commissions").get().count, 2);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.matchmakerDatabase = previousDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = previousVersion;
    db.close();
  }
});
