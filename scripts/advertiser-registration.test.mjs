import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import nextServer from "next/server.js";
import ts from "typescript";

const source = ts.transpileModule(
  readFileSync(new URL("../src/app/api/advertiser/route.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

function handler(authenticated = true) {
  const registrations = [];
  const compiledModule = { exports: {} };
  const require = id => {
    if (id === "next/server") return nextServer;
    if (id === "../../../lib/ad-manager-access") return { registerAdManager: id => registrations.push(id) };
    if (id === "../../../lib/session") return { getCurrentUser: async () => authenticated ? { id: "advertiser-fixture" } : null };
    throw new Error(`Unexpected route import: ${id}`);
  };
  new Function("require", "module", "exports", source)(require, compiledModule, compiledModule.exports);
  return { ...compiledModule.exports, registrations };
}

test("registers the authenticated user without relying on proxy host headers", async () => {
  const route = handler();
  const response = await route.POST(new nextServer.NextRequest("http://localhost/api/advertiser", {
    method: "POST", headers: { "x-advertiser-registration": "1", "sec-fetch-site": "same-origin", origin: "https://public.example.test", host: "internal.example.test" },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(route.registrations, ["advertiser-fixture"]);
});

test("rejects unmarked, cross-origin and unauthenticated requests", async () => {
  for (const [headers, authenticated, status] of [
    [{}, true, 403],
    [{ "x-advertiser-registration": "1", "sec-fetch-site": "cross-site" }, true, 403],
    [{ "x-advertiser-registration": "1", "sec-fetch-site": "same-site" }, true, 403],
    [{ "x-advertiser-registration": "1" }, false, 401],
  ]) {
    const route = handler(authenticated);
    const response = await route.POST(new nextServer.NextRequest("http://localhost/api/advertiser", { method: "POST", headers }));
    assert.equal(response.status, status);
    assert.deepEqual(route.registrations, []);
  }
});

test("rejects cross-origin preflight", () => {
  const response = handler().OPTIONS();
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});
