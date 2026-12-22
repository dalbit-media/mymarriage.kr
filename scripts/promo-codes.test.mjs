import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import nextServer from "next/server.js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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

test("membership picker displays regular prices and term savings without affecting balance plans", () => {
  const plans = load("../src/lib/payment-plans.ts");
  const modal = load("../src/app/payment-modal.tsx", {
    "@tosspayments/tosspayments-sdk": { loadTossPayments: () => {} },
    "next/link": { __esModule: true, default: "a" },
    "../lib/payment-plans": plans,
    "./payment-modal.module.css": { __esModule: true, default: {modal:"modal",checkout:"checkout"} },
  });
  const render = mode => renderToStaticMarkup(createElement(modal.default, { open: true, mode, onClose: () => {} }));
  const membership = render("membership");
  assert.match(membership, /기간 10% 할인<\/small><small[^>]*>−14,700원<\/small>/);
  assert.match(membership, /정가 <del>147,000원<\/del>/);
  assert.match(membership, /기간 20% 할인<\/small><small[^>]*>−58,800원<\/small>/);
  assert.match(membership, /정가 <del>294,000원<\/del>/);
  assert.match(membership, /멤버십 가격 내역.*정가.*49,000원.*기간 할인 \(0%\).*0원.*프로모션 추가 할인 \(미적용\).*0원.*결제 예정 금액.*49,000원/);
  const balance = render("balance");
  assert.match(membership, /class="modal checkout"/);
  assert.match(balance, /class="modal checkout"/);
  assert.match(balance, /50,000원.*100,000원.*300,000원/);
  assert.doesNotMatch(balance, /멤버십 가격 내역|기간 할인|정가/);
});

test("admin promotion rows are plain objects when passed to the client", async () => {
  const row = Object.assign(Object.create(null), { code: "SALE10", discount_percent: 10, active: 1, created_at: "2025-01-01", paid_uses: 0 });
  const page = load("../src/app/admin/promotions/page.tsx", {
    "../../../lib/admin": { requireFullAdmin: async () => {} },
    "../../../lib/database": { getDatabase: () => ({ prepare: sql => ({ all: () => sql.includes("SELECT partners.user_id") ? [] : [row] }) }) },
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
      INSERT INTO users (id, auth_provider, created_at) VALUES ('admin', 'test', '2025-01-01'), ('partner', 'test', '2025-01-01'), ('partner2', 'test', '2025-01-01'), ('client', 'test', '2025-01-01'), ('unreferred', 'test', '2025-01-01');
      INSERT INTO partners (user_id, code, created_at) VALUES ('partner', 'PARTNER', '2025-01-01'), ('partner2', 'PARTNER2', '2025-01-01');
      INSERT INTO referrals (user_id, partner_user_id, created_at) VALUES ('client', 'partner', '2025-01-01');
    `);
    globalThis.matchmakerDatabaseSchemaVersion = 13;
    database.getDatabase();
    const automatic = db.prepare("SELECT code, discount_percent FROM promo_codes WHERE partner_user_id = 'partner'").get();
    assert.match(automatic.code, /^P1[A-F0-9]{12}$/);
    assert.equal(automatic.discount_percent, 5);
    const plans = load("../src/lib/payment-plans.ts");
    assert.equal(plans.membershipPlans["1month"].price, 49000);
    assert.equal(plans.membershipPlans["3months"].price, 132300);
    assert.equal(plans.membershipPlans["6months"].price, 235200);
    assert.equal(plans.membershipPlans["6months"].durationDays, 180);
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
    assert.equal((await create({ code: "SALE10", discountPercent: 10, partnerUserId: "partner2" }, { "sec-fetch-site": "cross-site" })).status, 403);
    user = null;
    assert.equal((await create({ code: "SALE10", discountPercent: 10 })).status, 401);
    user = { id: "client" };
    assert.equal((await create({ code: "SALE10", discountPercent: 10 })).status, 403);
    user = { id: "admin" };
    for (const body of [
      { code: "x", discountPercent: 10 }, { code: "bad code", discountPercent: 10 },
      { code: "BAD_CODE", discountPercent: 10 }, { code: "BAD-CODE", discountPercent: 10 },
      { code: "SALE10", discountPercent: 0 }, { code: "SALE10", discountPercent: 31 },
      { code: "SALE10", discountPercent: 6 }, { code: "SALE10", discountPercent: 10.5 }, { code: "SALE10", discountPercent: "10" },
    ]) assert.equal((await create({ partnerUserId: "partner2", ...body })).status, 400);
    assert.equal((await create({ code: "SALE10", discountPercent: 10 })).status, 400);
    assert.equal((await create({ code: "SALE10", discountPercent: 10, partnerUserId: "missing" })).status, 404);
    assert.equal((await create({ code: "sale10", discountPercent: 10, partnerUserId: "partner2" })).status, 200);
    assert.equal((await create({ code: "SALE10", discountPercent: 20, partnerUserId: "partner2" })).status, 409);
    assert.deepEqual(actions[0][4], { discountPercent: 10, partnerUserId: "partner2" });
    assert.equal((await toggle({ code: "SALE10", discountPercent: 31 })).status, 400);
    assert.equal((await toggle({ code: "SALE10", discountPercent: 30 })).status, 200);
    assert.equal(promo.getPromoQuote(db, "6months", "SALE10").amount, 164640);
    assert.equal((await toggle({ code: "SALE10", discountPercent: 10 })).status, 200);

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
    assert.equal((await (await quote({ plan: "3months", promoCode: "SALE10" })).json()).amount, 119070);
    assert.equal((await (await quote({ plan: "6months", promoCode: "SALE10" })).json()).amount, 211680);
    user = { id: "partner2" };
    assert.equal((await quote({ plan: "1month", promoCode: "SALE10" })).status, 400);
    assert.equal((await order({ plan: "1month", promoCode: "SALE10" })).status, 400);
    user = { id: "client" };
    assert.equal((await quote({ plan: "1month", promoCode: "UNKNOWN" })).status, 400);
    assert.equal((await quote({ plan: "invalid", promoCode: "SALE10" })).status, 400);
    assert.equal((await order({ plan: "1month", promoCode: "UNKNOWN" })).status, 400);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM payments").get().count, 0);
    const regular = await (await order({ plan: "1month" })).json();
    assert.equal(regular.amount, 49000);
    assert.equal(db.prepare("SELECT partner_user_id FROM payments WHERE order_id = ?").get(regular.orderId).partner_user_id, "partner");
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
    assert.equal(db.prepare("SELECT partner_user_id FROM payments WHERE order_id = ?").get(discounted.orderId).partner_user_id, "partner2");
    assert.equal(db.prepare("SELECT partner_user_id FROM referrals WHERE user_id = 'client'").get().partner_user_id, "partner");
    user = { id: "unreferred" };
    const existingMemberOrder = await (await order({ plan: "6months", promoCode: "SALE10" })).json();
    assert.equal(existingMemberOrder.amount, 211680);
    assert.equal(db.prepare("SELECT partner_user_id FROM payments WHERE order_id = ?").get(existingMemberOrder.orderId).partner_user_id, "partner2");
    user = { id: "client" };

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
    assert.deepEqual({ ...db.prepare("SELECT amount, partner_user_id FROM partner_commissions WHERE payment_id = ?").get(snapshot.id) }, { amount: 4410, partner_user_id: "partner2" });
    assert.equal(db.prepare("SELECT status FROM payments WHERE id = ?").get(snapshot.id).status, "paid");
    user = { id: "unreferred" };
    globalThis.fetch = async () => Response.json({ paymentKey: "six-key", orderId: existingMemberOrder.orderId, totalAmount: 211680, status: "DONE" });
    const before = Date.now();
    const sixMonthConfirmation = await confirmation.POST(request("/api/payments/confirm", "POST", { paymentKey: "six-key", orderId: existingMemberOrder.orderId, amount: 211680 }));
    assert.equal(sixMonthConfirmation.status, 200);
    const expiry = Date.parse(db.prepare("SELECT expires_at FROM memberships WHERE user_id = 'unreferred'").get().expires_at);
    assert.ok(expiry >= before + 180 * 86400000 && expiry <= Date.now() + 180 * 86400000);
    assert.equal(db.prepare("SELECT partner_commissions.amount FROM partner_commissions JOIN payments ON payments.id = partner_commissions.payment_id WHERE payments.order_id = ?").get(existingMemberOrder.orderId).amount, 21168);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.matchmakerDatabase = previousDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = previousVersion;
    db.close();
  }
});

test("legacy promotion history and pending orders survive migration", async () => {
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
      INSERT INTO partners (user_id, code, created_at) VALUES ('partner', 'OLDLINK', '2025-01-01');
      INSERT INTO promo_codes (code, discount_percent, created_at) VALUES ('OLD_50', 50, '2025-01-01');
      INSERT INTO payments (id, order_id, user_id, partner_user_id, plan_id, amount, created_at, updated_at)
        VALUES ('old', 'old-order', 'client', 'partner', '3months', 64500, '2025-01-01', '2025-01-01');
      INSERT INTO payment_promotions (payment_id, code, original_amount, discount_amount, discount_percent)
        VALUES ('old', 'OLD_50', 129000, 64500, 50);
      DROP INDEX promo_codes_partner_idx;
      ALTER TABLE promo_codes DROP COLUMN partner_user_id;
    `);
    globalThis.matchmakerDatabaseSchemaVersion = 16;
    database.getDatabase();
    const plans = load("../src/lib/payment-plans.ts");
    const promo = load("../src/lib/promo-codes.ts", { "./payment-plans": plans });
    assert.equal(promo.getPromoQuote(db, "3months", "OLD_50"), null);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM promo_codes WHERE partner_user_id = 'partner'").get().count, 1);
    db.prepare("UPDATE promo_codes SET active = 0 WHERE partner_user_id = 'partner'").run();
    globalThis.matchmakerDatabaseSchemaVersion = 16;
    database.getDatabase();
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM promo_codes WHERE partner_user_id = 'partner'").get().count, 1);
    assert.equal(db.prepare("SELECT active FROM promo_codes WHERE partner_user_id = 'partner'").get().active, 0);
    assert.equal(db.prepare("SELECT original_amount FROM payment_promotions WHERE payment_id = 'old'").get().original_amount, 129000);
    globalThis.fetch = async () => Response.json({ paymentKey: "old-key", orderId: "old-order", totalAmount: 64500, status: "DONE" });
    const confirmation = load("../src/app/api/payments/confirm/route.ts", {
      "next/server": nextServer, "../../../../lib/database": database, "../../../../lib/payment-plans": plans,
      "../../../../lib/mutation-request": load("../src/lib/mutation-request.ts"), "../../../../lib/session": { getCurrentUser: async () => ({ id: "client" }) },
      "../../../../lib/membership": { getMembershipStatus: () => ({ expiresAt: "future" }) },
      "../../../../lib/runtime-settings": { getRuntimeSetting: () => "fixture" },
    });
    const confirm = () => confirmation.POST(request("/api/payments/confirm", "POST", { paymentKey: "old-key", orderId: "old-order", amount: 64500 }));
    assert.equal((await confirm()).status, 200);
    assert.equal((await confirm()).status, 200);
    assert.equal(db.prepare("SELECT amount FROM partner_commissions WHERE payment_id = 'old'").get().amount, 6450);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.matchmakerDatabase = previousDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = previousVersion;
    db.close();
  }
});

test("invitation carries only the owning partner's active code across signup", async () => {
  const db = new DatabaseSync(":memory:");
  const previousDatabase = globalThis.matchmakerDatabase;
  const previousVersion = globalThis.matchmakerDatabaseSchemaVersion;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    db.exec(`
      INSERT INTO users (id, auth_provider, created_at) VALUES ('partner', 'test', '2025-01-01'), ('other', 'test', '2025-01-01');
      INSERT INTO partners (user_id, code, created_at) VALUES ('partner', 'OLDLINK', '2025-01-01'), ('other', 'OTHERLINK', '2025-01-01');
      INSERT INTO promo_codes (code, discount_percent, partner_user_id, created_at) VALUES ('SALE10', 10, 'partner', '2025-01-01');
    `);
    const plans = load("../src/lib/payment-plans.ts");
    const promo = load("../src/lib/promo-codes.ts", { "./payment-plans": plans });
    const referrals = { referralCookieName: "referral", referralDurationSeconds: 30 * 24 * 60 * 60 };
    const invitation = load("../src/app/r/[code]/route.ts", {
      "next/server": nextServer, "../../../lib/database": database, "../../../lib/promo-codes": promo, "../../../lib/referrals": referrals,
    });
    const visit = (partnerCode, query = "") => invitation.GET(new Request(`http://example.test/r/${partnerCode}${query}`), { params: Promise.resolve({ code: partnerCode }) });
    const response = await visit("OLDLINK", "?promo=SALE10");
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), "/");
    assert.equal(response.cookies.get(promo.promoCookieName).value, "SALE10");
    assert.ok(response.cookies.get("referral"));
    let cookie = response.cookies.get(promo.promoCookieName).value;
    const quote = load("../src/app/api/payments/quote/route.ts", {
      "next/server": nextServer, "next/headers": { cookies: async () => ({ get: name => name === promo.promoCookieName ? { value: cookie } : undefined }) },
      "../../../../lib/database": database, "../../../../lib/payment-plans": plans, "../../../../lib/promo-codes": promo,
      "../../../../lib/mutation-request": load("../src/lib/mutation-request.ts"), "../../../../lib/session": { getCurrentUser: async () => null },
    });
    assert.deepEqual(await (await quote.GET()).json(), { promoCode: "SALE10" });
    assert.equal((await visit("OTHERLINK", "?promo=SALE10")).cookies.get(promo.promoCookieName).value, "");
    assert.equal((await visit("OLDLINK")).status, 307);
    assert.equal((await visit("UNKNOWN")).status, 404);
    db.prepare("UPDATE promo_codes SET active = 0 WHERE code = 'SALE10'").run();
    assert.deepEqual(await (await quote.GET()).json(), { promoCode: null });
    cookie = "";
    assert.deepEqual(await (await quote.GET()).json(), { promoCode: null });
  } finally {
    globalThis.matchmakerDatabase = previousDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = previousVersion;
    db.close();
  }
});
