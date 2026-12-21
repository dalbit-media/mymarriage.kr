import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import nextServer from "next/server.js";
import ts from "typescript";

const { NextRequest } = nextServer;
const source = ts.transpileModule(
  readFileSync(new URL("../src/app/api/partner/route.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

function handler(authenticated = true) {
  const state = { registrations: [], authCalls: 0 };
  const compiledModule = { exports: {} };
  const require = id => {
    if (id === "next/server") return nextServer;
    if (id === "../../../lib/partner-access") return { registerPartner: id => state.registrations.push(id) };
    if (id === "../../../lib/session") return {
      getCurrentUser: async () => {
        state.authCalls++;
        return authenticated ? { id: "partner-origin-fixture" } : null;
      },
    };
    throw new Error(`Unexpected route import: ${id}`);
  };
  new Function("require", "module", "exports", source)(require, compiledModule, compiledModule.exports);
  return { POST: compiledModule.exports.POST, OPTIONS: compiledModule.exports.OPTIONS, state };
}

test("enrolls an authenticated user when Origin is omitted", async () => {
  const route = handler();
  const request = new NextRequest("http://127.0.0.1:3003/api/partner", {
    method: "POST", headers: { "x-partner-registration": "1" },
  });
  const response = await route.POST(request);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(route.state.registrations, ["partner-origin-fixture"]);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("enrolls an authenticated same-origin caller behind a rewritten proxy host", async () => {
  const route = handler();
  const response = await route.POST(new NextRequest("http://localhost:3003/api/partner", {
    method: "POST", headers: { host: "internal-proxy:3003", origin: "https://public.example.test", "x-partner-registration": "1", "sec-fetch-site": "same-origin" },
  }));
  assert.equal(response.status, 200);
  assert.equal(route.state.registrations.length, 1);
});

test("preserves local, IPv6 and HTTPS registration requests", async () => {
  for (const [url, host, origin] of [
    ["http://localhost:3003/api/partner", "localhost:3003", "http://localhost:3003"],
    ["https://example.test/api/partner", "example.test", "https://example.test"],
    ["http://[::1]:3003/api/partner", "[::1]:3003", "http://[::1]:3003"],
  ]) {
    const route = handler();
    assert.equal((await route.POST(new NextRequest(url, { method: "POST", headers: { host, origin, "x-partner-registration": "1" } }))).status, 200);
  }
});

test("rejects form-like requests and incorrect registration headers before authentication", async () => {
  for (const value of ["", "0", "true"]) {
    const route = handler();
    const response = await route.POST(new NextRequest("http://127.0.0.1:3003/api/partner", {
      method: "POST", headers: { origin: "http://127.0.0.1:3003", ...(value ? { "x-partner-registration": value } : {}) },
    }));
    assert.equal(response.status, 403);
    assert.equal(route.state.authCalls, 0);
    assert.deepEqual(route.state.registrations, []);
  }
});

test("rejects cross-origin Fetch Metadata even with the registration header", async () => {
  for (const site of ["cross-site", "same-site", "invalid", ""]) {
    const route = handler();
    assert.equal((await route.POST(new NextRequest("https://example.test/api/partner", {
      method: "POST", headers: { "x-partner-registration": "1", "sec-fetch-site": site },
    }))).status, 403);
    assert.equal(route.state.authCalls, 0);
    assert.deepEqual(route.state.registrations, []);
  }
});

test("rejects CORS preflight so cross-origin scripts cannot send the registration header", () => {
  const route = handler();
  const response = route.OPTIONS();
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
  assert.equal(route.state.authCalls, 0);
});

test("a legitimate local origin still requires a signed-in account", async () => {
  const route = handler(false);
  const response = await route.POST(new NextRequest("http://127.0.0.1:3003/api/partner", {
    method: "POST", headers: { "x-partner-registration": "1" },
  }));
  assert.equal(response.status, 401);
  assert.deepEqual(route.state.registrations, []);
});
