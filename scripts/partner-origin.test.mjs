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
  return { POST: compiledModule.exports.POST, state };
}

test("joins from the actual IPv4 host despite NextRequest URL normalization", async () => {
  const route = handler();
  const request = new NextRequest("http://127.0.0.1:3003/api/partner", {
    method: "POST", headers: { host: "127.0.0.1:3003", origin: "http://127.0.0.1:3003" },
  });
  const response = await route.POST(request);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(route.state.registrations, ["partner-origin-fixture"]);
});

test("joins from the actual IPv6 host despite NextRequest URL normalization", async () => {
  const route = handler();
  const response = await route.POST(new NextRequest("http://[::1]:3003/api/partner", {
    method: "POST", headers: { host: "[::1]:3003", origin: "http://[::1]:3003" },
  }));
  assert.equal(response.status, 200);
  assert.equal(route.state.registrations.length, 1);
});

test("preserves ordinary localhost, HTTPS and canonical default-port requests", async () => {
  for (const [url, host, origin] of [
    ["http://localhost:3003/api/partner", "localhost:3003", "http://localhost:3003"],
    ["https://example.test/api/partner", "example.test", "https://example.test"],
    ["https://example.test/api/partner", "EXAMPLE.test:443", "https://example.test"],
  ]) {
    const route = handler();
    assert.equal((await route.POST(new NextRequest(url, { method: "POST", headers: { host, origin } }))).status, 200);
  }
});

test("rejects cross-site, cross-port, cross-scheme and malformed authorities before authentication", async () => {
  for (const [host, origin] of [
    ["127.0.0.1:3003", "https://attacker.test"],
    ["127.0.0.1:3003", "http://localhost:3003"],
    ["127.0.0.1:3003", "http://127.0.0.1:3004"],
    ["127.0.0.1:3003", "https://127.0.0.1:3003"],
    ["127.0.0.1:3003", "null"],
    ["127.0.0.1:3003", ""],
    ["user@127.0.0.1:3003", "http://127.0.0.1:3003"],
    ["127.0.0.1:3003/path", "http://127.0.0.1:3003"],
    ["127.0.0.1:3003?query", "http://127.0.0.1:3003"],
    ["127.0.0.1:invalid", "http://127.0.0.1:3003"],
  ]) {
    const route = handler();
    const response = await route.POST(new NextRequest("http://127.0.0.1:3003/api/partner", {
      method: "POST", headers: { host, ...(origin ? { origin } : {}) },
    }));
    assert.equal(response.status, 403, `${host} / ${origin}`);
    assert.equal(route.state.authCalls, 0);
    assert.deepEqual(route.state.registrations, []);
  }
});

test("retains Request URL validation when no Host header is supplied", async () => {
  const route = handler();
  assert.equal((await route.POST(new Request("https://example.test/api/partner", {
    method: "POST", headers: { origin: "https://example.test" },
  }))).status, 200);
});

test("a legitimate local origin still requires a signed-in account", async () => {
  const route = handler(false);
  const response = await route.POST(new NextRequest("http://127.0.0.1:3003/api/partner", {
    method: "POST", headers: { host: "127.0.0.1:3003", origin: "http://127.0.0.1:3003" },
  }));
  assert.equal(response.status, 401);
  assert.deepEqual(route.state.registrations, []);
});
