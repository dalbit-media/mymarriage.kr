import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

test("session changes refresh silently without treating failed checks as logout", async () => {
  const source = ts.transpileModule(readFileSync(new URL("../src/app/session-boundary.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const effects = [];
  let refreshes = 0;
  let identity = null;
  let fail = false;
  let errors = 0;
  const router = { refresh: () => { refreshes++; } };
  const mockedReact = { useEffect: effect => effects.push(effect), useRef: current => ({ current }) };
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    if (id === "react") return mockedReact;
    if (id === "next/navigation") return { useRouter: () => router };
    if (id === "./session-change") return { broadcastSessionChange: () => {}, localSessionChangeEvent: "local-change", sessionChangeKey: "session-change" };
    return require(id);
  }, compiled, compiled.exports);

  const original = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, error: console.error };
  const fakeWindow = Object.assign(new EventTarget(), { setInterval: () => 1, clearInterval: () => {} });
  const fakeDocument = Object.assign(new EventTarget(), { visibilityState: "visible" });
  try {
    globalThis.window = fakeWindow;
    globalThis.document = fakeDocument;
    globalThis.fetch = async () => fail
      ? new Response("", { status: 503 })
      : Response.json({ user: identity === null ? null : { id: identity } });
    console.error = () => { errors++; };
    const output = compiled.exports.default({ children: React.createElement("span", null, "draft") });
    assert.equal(renderToStaticMarkup(output), "<span>draft</span>");
    const cleanup = effects[0]();
    const wait = () => new Promise(resolve => setImmediate(resolve));
    const notify = async key => {
      fakeWindow.dispatchEvent(Object.assign(new Event("storage"), { key }));
      await wait();
    };
    await wait();
    fail = true;
    await notify("session-change");
    assert.equal(errors, 1);
    assert.equal(refreshes, 0);
    fail = false;
    identity = "first-user";
    await notify("session-change");
    assert.equal(refreshes, 1);
    await notify("session-change");
    assert.equal(refreshes, 1);
    identity = null;
    await notify("session-change");
    assert.equal(refreshes, 2);
    identity = "local-user";
    fakeWindow.dispatchEvent(new Event("local-change"));
    await wait();
    assert.equal(refreshes, 2);
    cleanup();
  } finally {
    globalThis.window = original.window;
    globalThis.document = original.document;
    globalThis.fetch = original.fetch;
    console.error = original.error;
  }
});
