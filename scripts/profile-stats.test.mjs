import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import nextServer from "next/server.js";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(path, imports) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => id in imports ? imports[id] : require(id), compiled, compiled.exports);
  return compiled.exports;
}

test("photo statistics compare distinct viewers in adjacent rolling 30-day periods", async () => {
  const db = new DatabaseSync(":memory:");
  const now = Date.now;
  let user = {id:"owner"};
  try {
    Date.now = () => Date.parse("2026-12-21T12:00:00.000Z");
    db.exec(`
      CREATE TABLE profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE telemetry_events (user_id TEXT, event TEXT, metadata TEXT, created_at TEXT);
      CREATE TABLE profile_saves (profile_user_id TEXT, created_at TEXT);
      CREATE TABLE interests (recipient_user_id TEXT);
      CREATE TABLE profile_photo_views (profile_user_id TEXT, viewer_user_id TEXT, photo_key TEXT, created_at TEXT);
    `);
    const sources = ["data:image/png;base64,photo-a","data:image/png;base64,photo-b","data:image/png;base64,photo-c"];
    db.prepare("INSERT INTO profiles VALUES (?,?)").run("owner",JSON.stringify({photos:sources}));
    const add = (photo,viewer,date,owner="owner") => db.prepare("INSERT INTO profile_photo_views VALUES (?,?,?,?)")
      .run(owner,viewer,createHash("sha256").update(sources[photo]).digest("hex"),date);
    add(0,"one","2026-11-21T12:00:00.000Z");
    add(0,"one","2026-12-01T12:00:00.000Z");
    add(0,"two","2026-12-20T12:00:00.000Z");
    add(0,"one","2026-10-22T12:00:00.000Z");
    add(0,"three","2026-11-21T11:59:59.999Z");
    add(0,"old","2026-10-22T11:59:59.999Z");
    add(1,"future","2026-12-21T12:00:00.000Z");
    add(1,"other-owner","2026-12-20T12:00:00.000Z","other");
    const route = load("../src/app/api/profile/stats/route.ts",{
      "next/server":nextServer,
      "../../../../lib/database":{getDatabase:()=>db},
      "../../../../lib/session":{getCurrentUser:async()=>user},
    });
    const response = await route.GET();
    assert.equal(response.status,200);
    const stats = await response.json();
    assert.deepEqual(stats.photos,[
      {index:0,views:4,recentViews:2,previousViews:2},
      {index:1,views:1,recentViews:0,previousViews:0},
      {index:2,views:0,recentViews:0,previousViews:0},
    ]);
    db.prepare("UPDATE profiles SET data=? WHERE user_id=?").run(JSON.stringify({photos:[sources[2],sources[0]]}),"owner");
    const reordered = await (await route.GET()).json();
    assert.deepEqual(reordered.photos,[
      {index:0,views:0,recentViews:0,previousViews:0},
      {index:1,views:4,recentViews:2,previousViews:2},
    ]);
    user = {id:"missing"};
    assert.equal((await route.GET()).status,404);
    user = null;
    assert.equal((await route.GET()).status,401);
  } finally {
    Date.now = now;
    db.close();
  }
});
