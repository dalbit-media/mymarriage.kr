import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import ts from "typescript";

function loadModule(path, imports) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiledModule = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    if (id === "server-only") return {};
    if (!(id in imports)) throw new Error(`Unexpected import: ${id}`);
    return imports[id];
  }, compiledModule, compiledModule.exports);
  return compiledModule.exports;
}

test("advertiser registration is persistent, idempotent and compatible with partner access", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE ad_managers (user_id TEXT PRIMARY KEY, created_at TEXT NOT NULL); CREATE TABLE admin_users (user_id TEXT PRIMARY KEY); CREATE TABLE partners (user_id TEXT PRIMARY KEY)");
    const user = { id: "fixture", email: null, phone: null };
    const navigation = { redirect: path => { throw new Error(`redirect:${path}`); } };
    const session = { getCurrentUser: async () => user };
    const database = { getDatabase: () => db };
    const view = { isFullAdminMode: async () => false };
    const admin = loadModule("../src/lib/admin.ts", {
      "next/navigation": navigation, "node:crypto": await import("node:crypto"),
      "./database": database, "./session": session, "./admin-view": view,
      "./runtime-settings": { getRuntimeSetting: () => "" },
    });

    const advertiser = loadModule("../src/lib/ad-manager-access.ts", {
      "next/navigation": navigation, "./admin": admin, "./admin-view": view,
      "./session": session, "./database": database,
    });
    const partner = loadModule("../src/lib/partner-access.ts", {
      "node:crypto": await import("node:crypto"), "next/navigation": navigation,
      "./database": database, "./admin": admin, "./admin-view": view, "./session": session,
    });
    assert.equal(admin.isAdManager(user), false);
    advertiser.registerAdManager(user.id);
    advertiser.registerAdManager(user.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM ad_managers").get().count, 1);
    assert.equal(admin.isAdManager(user), true);
    assert.equal(admin.isAdmin(user), false);
    db.prepare("INSERT INTO partners (user_id) VALUES (?)").run(user.id);
    assert.deepEqual(await advertiser.requireAdManager(), user);
    assert.deepEqual(await partner.requirePartner(), user);
  } finally {
    db.close();
  }
});

test("OAuth context preserves the advertiser return path without breaking existing partner contexts", async () => {
  const oauth = loadModule("../src/lib/oauth.ts", {
    "node:crypto": await import("node:crypto"),
    jose: {},
    "./database": {},
    "./referrals": {},
    "./runtime-settings": {},
  });
  const advertiser = oauth.createOAuthContext("google", false, true);
  assert.equal(oauth.readOAuthContext(advertiser.value).advertiserSignup, true);
  const partner = oauth.createOAuthContext("google", true);
  assert.equal(oauth.readOAuthContext(partner.value).partnerSignup, true);
  const oldValue = Buffer.from(JSON.stringify({ provider: "google", state: "state", verifier: "verifier" })).toString("base64url");
  assert.equal(oauth.readOAuthContext(oldValue).advertiserSignup, false);
  const review = oauth.createOAuthContext("google", false, false, "profile=review");
  assert.equal(oauth.readOAuthContext(review.value).signupQuery, "profile=review");
  assert.equal(oauth.readOAuthContext(oldValue).signupQuery, "");
});
