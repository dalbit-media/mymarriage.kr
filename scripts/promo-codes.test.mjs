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
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    if (id === "server-only") return {};
    return id in imports ? imports[id] : require(id);
  }, compiled, compiled.exports);
  return compiled.exports;
}

function request(path, method, body, headers = {}) {
  return new Request(`http://internal.test${path}`, {
    method,
    headers: { origin: "https://public.test", "sec-fetch-site": "same-origin", "x-mymarriage-request": "1", "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("admin promotion rows are plain objects when passed to the client", async () => {
  const row = Object.assign(Object.create(null), { code: "SALE10", discount_percent: 10, active: 1, created_at: "2025-01-01", paid_uses: 0 });
  const page = load("../src/app/admin/promotions/page.tsx", {
    "../../../lib/admin": { requireFullAdmin: async () => {} },
    "../../../lib/database": { getDatabase: () => ({ prepare: () => ({ all: () => [row] }) }) },
    "../admin.module.css": { __esModule: true, default: {} },
    "./promotion-manager": { __esModule: true, default: () => null },
  });
  const element = await page.default();
  const manager = element.props.children[2];
  assert.equal(Object.getPrototypeOf(manager.props.promotions[0]), Object.prototype);
  assert.equal(manager.props.promotions[0].code, "SALE10");
});

test("payment mutations accept proxy-safe same-origin requests but reject cross-site requests", () => {
  const { isTrustedMutationRequest } = load("../src/lib/mutation-request.ts");
  assert.equal(isTrustedMutationRequest(request("/api/payments", "POST", {})), true);
  assert.equal(isTrustedMutationRequest(request("/api/payments", "POST", {}, { "sec-fetch-site": "cross-site" })), false);
  assert.equal(isTrustedMutationRequest(request("/api/payments", "POST", {}, { "x-mymarriage-request": "0" })), false);
  assert.equal(isTrustedMutationRequest(new Request("http://internal.test/api/payments", {
    method: "POST", headers: { origin: "http://internal.test" },
  })), true);
});

test("promo management and discounted orders are authorized, snapshotted, and paid idempotently", async () => {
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
      INSERT INTO users (id, auth_provider, created_at) VALUES ('admin', 'test', '2025-01-01'), ('partner', 'test', '2025-01-01'), ('client', 'test', '2025-01-01');
      INSERT INTO partners (user_id, code, created_at) VALUES ('partner', 'PARTNER', '2025-01-01');
      INSERT INTO referrals (user_id, partner_user_id, created_at) VALUES ('client', 'partner', '2025-01-01');
    `);
    globalThis.matchmakerDatabaseSchemaVersion = 13;
    database.getDatabase();
    const plans = load("../src/lib/payment-plans.ts");
    const promo = load("../src/lib/promo-codes.ts", { "./payment-plans": plans });
    const mutation = load("../src/lib/mutation-request.ts");
    let user = { id: "admin" };
    const session = { getCurrentUser: async () => user };
    const actions = [];
    const admin = { isAdmin: candidate => candidate.id === "admin", recordAdminAction: (...args) => actions.push(args) };
    const management = load("../src/app/api/admin/promotions/route.ts", {
      "next/server": nextServer, "../../../../lib/admin": admin, "../../../../lib/database": database,
      "../../../../lib/promo-codes": promo, "../../../../lib/mutation-request": mutation, "../../../../lib/session": session,
    });
    const create = (body, headers) => management.POST(request("/api/admin/promotions", "POST", body, headers));
    const toggle = body => management.PATCH(request("/api/admin/promotions", "PATCH", body));
    assert.equal(management.OPTIONS().status, 403);
    assert.equal((await create({ code: "SALE10", discountPercent: 10 }, { "sec-fetch-site": "cross-site" })).status, 403);
    user = null;
    assert.equal((await create({ code: "SALE10", discountPercent: 10 })).status, 401);
    user = { id: "client" };
    assert.equal((await create({ code: "SALE10", discountPercent: 10 })).status, 403);
    user = { id: "admin" };
    for (const body of [
      { code: "x", discountPercent: 10 }, { code: "bad code", discountPercent: 10 },
      { code: "SALE10", discountPercent: 0 }, { code: "SALE10", discountPercent: 100 },
      { code: "SALE10", discountPercent: 10.5 }, { code: "SALE10", discountPercent: "10" },
    ]) assert.equal((await create(body)).status, 400);
    assert.equal((await create({ code: "sale10", discountPercent: 10 })).status, 200);
    assert.equal((await create({ code: "SALE10", discountPercent: 20 })).status, 409);
    assert.deepEqual(actions[0][4], { discountPercent: 10 });

    const quoteRoute = load("../src/app/api/payments/quote/route.ts", {
      "next/server": nextServer, "../../../../lib/database": database, "../../../../lib/payment-plans": plans,
      "../../../../lib/promo-codes": promo, "../../../../lib/mutation-request": mutation, "../../../../lib/session": session,
    });
    const membership = { getMembershipStatus: () => ({ expiresAt: "future" }), isLocalMembershipBypassEnabled: () => false };
    const payments = load("../src/app/api/payments/route.ts", {
      "next/server": nextServer, "../../../lib/database": database, "../../../lib/payment-plans": plans,
      "../../../lib/promo-codes": promo, "../../../lib/mutation-request": mutation, "../../../lib/session": session,
      "../../../lib/membership": membership, "../../../lib/runtime-settings": { getRuntimeSetting: () => "fixture" },
    });
    const quote = body => quoteRoute.POST(request("/api/payments/quote", "POST", body));
    const order = body => payments.POST(request("/api/payments", "POST", body));
    assert.equal(quoteRoute.OPTIONS().status, 403);
    assert.equal(payments.OPTIONS().status, 403);
    user = null;
    assert.equal((await quote({ plan: "1month", promoCode: "SALE10" })).status, 401);
    user = { id: "client" };
    assert.deepEqual(await (await quote({ plan: "1month", promoCode: " sale10 " })).json(),
      { code: "SALE10", discountPercent: 10, originalAmount: 49000, discountAmount: 4900, amount: 44100 });
    assert.equal((await (await quote({ plan: "3months", promoCode: "SALE10" })).json()).amount, 116100);
    assert.equal((await quote({ plan: "1month", promoCode: "UNKNOWN" })).status, 400);
    assert.equal((await quote({ plan: "invalid", promoCode: "SALE10" })).status, 400);
    assert.equal((await order({ plan: "1month", promoCode: "UNKNOWN" })).status, 400);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM payments").get().count, 0);
    const regular = await (await order({ plan: "1month" })).json();
    assert.equal(regular.amount, 49000);
    const discounted = await (await order({ plan: "1month", promoCode: "sale10", amount: 1 })).json();
    assert.equal(discounted.amount, 44100);
    const snapshot = db.prepare(`SELECT payments.id, payments.amount, payment_promotions.code, payment_promotions.original_amount,
      payment_promotions.discount_amount, payment_promotions.discount_percent FROM payments JOIN payment_promotions
      ON payments.id = payment_promotions.payment_id WHERE payments.order_id = ?`).get(discounted.orderId);
    assert.equal(snapshot.amount, 44100);
    assert.equal(snapshot.code, "SALE10");
    assert.equal(snapshot.original_amount, 49000);
    assert.equal(snapshot.discount_amount, 4900);
    assert.equal(snapshot.discount_percent, 10);

    user = { id: "admin" };
    assert.equal((await toggle({ code: "sale10", active: false })).status, 200);
    assert.equal((await toggle({ code: "missing", active: true })).status, 404);
    assert.equal((await toggle({ code: "SALE10", active: "false" })).status, 400);
    user = { id: "client" };
    assert.equal((await quote({ plan: "1month", promoCode: "SALE10" })).status, 400);
    assert.equal((await order({ plan: "1month", promoCode: "SALE10" })).status, 400);

    let confirmations = 0;
    globalThis.fetch = async () => {
      confirmations++;
      return Response.json({ paymentKey: "test-key", orderId: discounted.orderId, totalAmount: 44100, status: "DONE" });
    };
    const confirmation = load("../src/app/api/payments/confirm/route.ts", {
      "next/server": nextServer, "../../../../lib/database": database, "../../../../lib/payment-plans": plans,
      "../../../../lib/mutation-request": mutation, "../../../../lib/session": session, "../../../../lib/membership": membership,
      "../../../../lib/runtime-settings": { getRuntimeSetting: () => "fixture" },
    });
    const confirm = amount => confirmation.POST(request("/api/payments/confirm", "POST", { paymentKey: "test-key", orderId: discounted.orderId, amount }));
    assert.equal((await confirm(49000)).status, 400);
    assert.equal((await confirm(44100)).status, 200);
    assert.equal((await confirm(44100)).status, 200);
    assert.equal(confirmations, 1);
    assert.equal(db.prepare("SELECT amount FROM partner_commissions WHERE payment_id = ?").get(snapshot.id).amount, 4410);
    assert.equal(db.prepare("SELECT status FROM payments WHERE id = ?").get(snapshot.id).status, "paid");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.matchmakerDatabase = previousDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = previousVersion;
    db.close();
  }
});
