import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import nextServer from "next/server.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL("../src/app/signup/page.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const pathSource = ts.transpileModule(readFileSync(new URL("../src/lib/return-path.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const paths = { exports: {} };
new Function("require", "module", "exports", pathSource)(require, paths, paths.exports);

function renderSignup(query) {
  const compiled = { exports: {} };
  const imports = {
    "next/navigation": { useRouter: () => ({}), useSearchParams: () => new URLSearchParams(query) },
    "../brand-logo": { __esModule: true, default: () => null },
    "../profile/profile-data.json": require("../src/app/profile/profile-data.json"),
    "../profile/profile.module.css": { __esModule: true, default: {} },
    "./signup.module.css": { __esModule: true, default: {} },
    "../../lib/return-path": paths.exports,
    "../session-change": { announceSessionChange: () => {} },
  };
  new Function("require", "module", "exports", source)(id => id in imports ? imports[id] : require(id), compiled, compiled.exports);
  return renderToStaticMarkup(React.createElement(compiled.exports.default));
}

test("signup guidance follows each entry point", () => {
  const member = renderSignup("");
  assert.match(member, /먼저 계정을 만들거나 로그인한 뒤 무료 익명 프로필/);
  assert.ok(member.indexOf("가입하거나 기존 계정으로 로그인") < member.indexOf("무료 익명 프로필 작성 및 제출"));

  const review = renderSignup("profile=review");
  assert.match(review, /이 브라우저에 작성한 내용이 남아 있다면/);
  assert.match(review, /이미 프로필이 있는 계정은 기존 프로필이 유지/);
  assert.match(review, /프로필과 연결할 계정 만들기/);
  assert.match(review, /oauth\/kakao\?profile=review/);

  const partner = renderSignup("next=%2Fpartner");
  assert.match(partner, /링크 공유로 시작하는/);
  assert.match(partner, /평생 커미션/);
  assert.match(partner, /가입하고 파트너 등록/);
  assert.match(partner, /oauth\/kakao\?next=%2Fpartner/);

  const advertiser = renderSignup("next=%2Fonline-fair%2Fmanage");
  assert.match(advertiser, /광고 시작 화면에서 광고주 권한 등록/);
  assert.match(advertiser, /이 브라우저에만 저장되는 데모/);
  assert.match(advertiser, /oauth\/kakao\?next=%2Fonline-fair%2Fmanage/);

  assert.match(renderSignup("next=%2Fmessages"), /내 프로필의 대화 메뉴/);
  assert.match(renderSignup("next=%2Fadmin"), /해당 권한이 있는 계정만/);
});

test("membership intent does not turn a partner or advertiser page into role signup", () => {
  for (const next of ["/partner", "/online-fair/manage"]) {
    const html = renderSignup(`next=${encodeURIComponent(next)}&intent=membership`);
    assert.match(html, /계정 확인만으로 결제되지 않습니다/);
    assert.doesNotMatch(html, /가입하고 파트너 등록/);
    assert.match(html, /oauth\/kakao\?intent=membership&amp;next=/);
  }
});

test("OAuth errors retain the originating signup context", async () => {
  const routeSource = ts.transpileModule(readFileSync(new URL("../src/app/api/auth/oauth/[provider]/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", routeSource)(id => {
    if (id === "next/server") return nextServer;
    if (id === "next/headers") return {};
    if (id.endsWith("/lib/return-path")) return paths.exports;
    if (id.endsWith("/lib/oauth")) return { isSocialProvider: () => true, getProviderSettings: () => null };
    throw new Error(`Unexpected import: ${id}`);
  }, compiled, compiled.exports);
  for (const [query, expected] of [
    ["profile=review", { profile: "review" }],
    ["intent=membership&next=%2Fpartner", { intent: "membership", next: "/partner" }],
    ["next=%2Fmessages", { next: "/messages" }],
  ]) {
    const response = await compiled.exports.GET(new Request(`https://example.test/api/auth/oauth/kakao?${query}`), { params: Promise.resolve({ provider: "kakao" }) });
    const location = new URL(response.headers.get("location"));
    assert.equal(location.pathname, "/signup");
    assert.equal(location.searchParams.get("error"), "provider_unavailable");
    for (const [key, value] of Object.entries(expected)) assert.equal(location.searchParams.get(key), value);
  }
});

test("membership OAuth never registers a role from the return path", async () => {
  const routeSource = ts.transpileModule(readFileSync(new URL("../src/app/api/auth/oauth/[provider]/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const calls = [];
  const compiled = { exports: {} };
  new Function("require", "module", "exports", routeSource)(id => {
    if (id === "next/server") return nextServer;
    if (id === "next/headers") return { cookies: async () => ({ set: () => {} }) };
    if (id.endsWith("/lib/return-path")) return paths.exports;
    if (id.endsWith("/lib/oauth")) return {
      isSocialProvider: () => true,
      getProviderSettings: () => ({ clientId: "test", authorizationUrl: "https://provider.example.test", scope: "" }),
      createOAuthContext: (...args) => { calls.push(args); return { state: "state", value: "context" }; },
      oauthCookieName: "oauth",
    };
    throw new Error(`Unexpected import: ${id}`);
  }, compiled, compiled.exports);
  for (const next of ["/partner", "/online-fair/manage"]) {
    await compiled.exports.GET(new Request(`https://example.test/api/auth/oauth/kakao?intent=membership&next=${encodeURIComponent(next)}`), { params: Promise.resolve({ provider: "kakao" }) });
    const [, partner, advertiser, query] = calls.at(-1);
    assert.equal(partner, false);
    assert.equal(advertiser, false);
    assert.equal(new URLSearchParams(query).get("next"), next);
  }
});

test("OAuth callback errors return to the same signup flow", async () => {
  const callbackSource = ts.transpileModule(readFileSync(new URL("../src/app/api/auth/oauth/[provider]/callback/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", callbackSource)(id => {
    if (id === "next/server") return nextServer;
    if (id === "next/headers") return { cookies: async () => ({ get: () => ({ value: "context" }), delete: () => {} }) };
    if (id.endsWith("/lib/return-path")) return paths.exports;
    if (id.endsWith("/lib/oauth")) return { oauthCookieName: "oauth", isSocialProvider: () => true, readOAuthContext: () => ({ provider: "kakao", state: "expected", signupQuery: "profile=review" }) };
    if (id.endsWith("/lib/session") || id.endsWith("/lib/referrals") || id.endsWith("/lib/partner-access")) return {};
    throw new Error(`Unexpected import: ${id}`);
  }, compiled, compiled.exports);
  const response = await compiled.exports.GET(new Request("https://example.test/api/auth/oauth/kakao/callback?code=code&state=wrong"), { params: Promise.resolve({ provider: "kakao" }) });
  const location = new URL(response.headers.get("location"));
  assert.equal(location.searchParams.get("profile"), "review");
  assert.equal(location.searchParams.get("error"), "oauth_invalid");
});

test("return destinations are local and keep queries and fragments", () => {
  for (const [value, expected] of [
    ["/messages?conversation=abc#thread", "/messages?conversation=abc#thread"],
    ["/partner?tab=details", "/partner?tab=details"],
    ["//evil.example", null],
    ["/\\evil.example", null],
    ["/other/..//evil.example", null],
    ["/%2e%2e//evil.example", null],
    ["/\r\n/evil.example", null],
    ["https://evil.example", null],
    ["/signup?next=%2F", null],
    ["/signup/", null],
  ]) assert.equal(paths.exports.safeReturnPath(value), expected);
  assert.match(renderSignup("next=%2Fmessages%3Fconversation%3Dabc%23thread"), /MEMBER MESSAGES/);
});

test("successful OAuth returns to the requested flow and uses GET after POST", async () => {
  const callbackSource = ts.transpileModule(readFileSync(new URL("../src/app/api/auth/oauth/[provider]/callback/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let context;
  const registrations = [];
  const compiled = { exports: {} };
  new Function("require", "module", "exports", callbackSource)(id => {
    if (id === "next/server") return nextServer;
    if (id === "next/headers") return { cookies: async () => ({ get: () => ({ value: "context" }), delete: () => {} }) };
    if (id.endsWith("/lib/return-path")) return paths.exports;
    if (id.endsWith("/lib/oauth")) return {
      oauthCookieName: "oauth", isSocialProvider: () => true, readOAuthContext: () => context,
      exchangeOAuthCode: async () => ({}), getOAuthIdentity: async () => ({ accountId: "fixture" }), upsertOAuthUser: () => "fixture",
    };
    if (id.endsWith("/lib/session")) return { createSession: async () => {} };
    if (id.endsWith("/lib/referrals")) return {};
    if (id.endsWith("/lib/partner-access")) return { registerPartner: id => registrations.push(id) };
    throw new Error(`Unexpected import: ${id}`);
  }, compiled, compiled.exports);
  for (const [extra, expected] of [
    [{ signupQuery: "next=%2Fmessages%3Fconversation%3Dabc%23thread" }, "/messages?conversation=abc#thread"],
    [{ signupQuery: "next=https%3A%2F%2Fevil.example" }, "/profile"],
    [{ signupQuery: "profile=review&next=%2Fpartner" }, "/profile"],
    [{ signupQuery: "next=%2Fpartner", partnerSignup: true }, "/admin"],
    [{ signupQuery: "next=%2Fonline-fair%2Fmanage", advertiserSignup: true }, "/online-fair/manage"],
  ]) {
    context = { provider: "kakao", state: "expected", signupQuery: "", ...extra };
    const form = new FormData();
    form.set("code", "fixture");
    form.set("state", "expected");
    const response = await compiled.exports.POST(new Request("https://example.test/api/auth/oauth/kakao/callback", { method: "POST", body: form }), { params: Promise.resolve({ provider: "kakao" }) });
    const location = new URL(response.headers.get("location"));
    assert.equal(response.status, 303);
    assert.equal(`${location.pathname}${location.search}${location.hash}`, expected);
  }
  assert.deepEqual(registrations, ["fixture"]);
});
