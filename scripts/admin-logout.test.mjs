import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL("../src/app/admin/admin-header.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;

function renderHeader(path, props) {
  const imports = {
    "next/link": { __esModule: true, default: "a" },
    "next/navigation": { usePathname: () => path },
    "../brand-logo": { __esModule: true, default: () => null },
    "./actions": { setAdminMode: "/admin/mode" },
    "./admin.module.css": { __esModule: true, default: {} },
  };
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => id in imports ? imports[id] : require(id), compiled, compiled.exports);
  return renderToStaticMarkup(createElement(compiled.exports.default, props));
}

test("admin, partner and advertising headers expose the existing POST logout action", () => {
  for (const [path, props, menu] of [
    ["/admin", { admin: true, adManager: false, partner: false, partnerCenterView: false }, "관리자 메뉴"],
    ["/admin", { admin: true, adManager: false, partner: false, partnerCenterView: true }, "파트너 메뉴"],
    ["/admin/referrals", { admin: false, adManager: false, partner: true, partnerCenterView: true }, "파트너 메뉴"],
    ["/admin/ads", { admin: false, adManager: true, partner: false, partnerCenterView: false }, "광고 관리 메뉴"],
    ["/admin/ads", { admin: false, adManager: true, partner: true, partnerCenterView: true }, "광고 관리 메뉴"],
  ]) {
    const html = renderHeader(path, props);
    assert.match(html, new RegExp(`aria-label="${menu}"`));
    assert.match(html, /<form[^>]*action="\/api\/auth\/logout"[^>]*method="post"[^>]*><button type="submit">로그아웃<\/button><\/form>/);
    assert.equal((html.match(/>로그아웃<\/button>/g) ?? []).length, 1);
  }
});

test("full admin navigation groups management links without changing partner navigation", async () => {
  const adminHeader = renderHeader("/admin", { admin: true, adManager: false, partner: false, partnerCenterView: false });
  assert.match(adminHeader, /href="\/admin\/manage">운영·설정/);
  assert.doesNotMatch(adminHeader, /href="\/admin\/telemetry"/);
  const partnerHeader = renderHeader("/admin", { admin: false, adManager: false, partner: true, partnerCenterView: true });
  assert.match(partnerHeader, /href="\/admin\/referrals"/);
  assert.doesNotMatch(partnerHeader, /href="\/admin\/manage"/);

  const source = ts.transpileModule(readFileSync(new URL("../src/app/admin/manage/page.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const imports = {
    "next/link": { __esModule: true, default: "a" },
    "../../../lib/admin": { requireFullAdmin: async () => {} },
    "../admin.module.css": { __esModule: true, default: {} },
  };
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => id in imports ? imports[id] : require(id), compiled, compiled.exports);
  const html = renderToStaticMarkup(await compiled.exports.default());
  for (const path of ["payments", "commissions", "promotions", "settings", "audit", "users", "growth", "activity", "telemetry", "risk"]) {
    assert.ok(html.includes(`href="/admin/${path}"`), path);
  }
});

test("logout clears the session and redirects on the browser-facing host", async () => {
  const routeSource = ts.transpileModule(readFileSync(new URL("../src/app/api/auth/logout/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let cleared = false;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", routeSource)(id => {
    if (id === "../../../../lib/session") return { clearSession: async () => { cleared = true; } };
    throw new Error(`Unexpected import: ${id}`);
  }, compiled, compiled.exports);
  const response = await compiled.exports.POST();
  assert.equal(cleared, true);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/");
});
