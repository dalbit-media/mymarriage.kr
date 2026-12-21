import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(path, imports = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    if (id in imports) return imports[id];
    return require(id);
  }, compiled, compiled.exports);
  return compiled.exports;
}

test("partner page shows correctly calculated, explicitly hypothetical bonus scenarios", async () => {
  const plans = load("../src/lib/payment-plans.ts");
  const page = load("../src/app/partner/page.tsx", {
    "next/link": { __esModule: true, default: "a" },
    "../../lib/database": { getDatabase: () => { throw new Error("Anonymous page should not access database"); } },
    "../../lib/payment-plans": plans,
    "../../lib/session": { getCurrentUser: async () => null },
    "../brand-logo": { __esModule: true, default: () => null },
    "../share-button": { __esModule: true, default: ({ path }) => `공유 링크: ${path}` },
    "../social-preview": { socialMetadata: () => ({}) },
    "./join-button": { __esModule: true, default: () => null },
    "./partner.module.css": { __esModule: true, default: {} },
  });
  const html = renderToStaticMarkup(await page.default());
  assert.match(html, /공유 링크: \/partner/);
  assert.match(html, /<h1>링크 공유로 시작해,<br\/><em>평생 커미션을<\/em><br\/>쌓아가는 비즈니스\.<\/h1>/);
  assert.match(html, /파트너 등록 후 나만의 소개 링크를 공유하세요\. 소개 관계 또는 프로모션 코드로 귀속된 유료 결제에 커미션이 적립됩니다/);
  assert.match(html, /<strong>10<small>%\+<\/small><\/strong><span>기본 커미션<br\/><b>유료 결제마다<\/b><\/span>/);
  const rows = [...html.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(match => match.slice(1));
  assert.equal(rows.length, 41);
  assert.deepEqual(rows[0], ["10명", "+0.00%p", "10.00%", "49,000원", "588,000원"]);
  for (let tier = 1; tier <= 40; tier++) {
    const members = tier * 250;
    const bonusQuarters = tier + (tier === 40 ? 2 : 0);
    const monthly = members * Math.floor(49000 * (40 + bonusQuarters) / 400);
    assert.deepEqual(rows[tier], [
      `${members.toLocaleString("ko-KR")}명 이상`,
      `+${(bonusQuarters / 4).toFixed(2)}%p`,
      `${(10 + bonusQuarters / 4).toFixed(2)}%`,
      `${monthly.toLocaleString("ko-KR")}원`,
      `${(monthly * 12).toLocaleString("ko-KR")}원`,
    ]);
  }
  assert.deepEqual(rows[1], ["250명 이상", "+0.25%p", "10.25%", "1,255,500원", "15,066,000원"]);
  assert.deepEqual(rows[20], ["5,000명 이상", "+5.00%p", "15.00%", "36,750,000원", "441,000,000원"]);
  assert.deepEqual(rows[40], ["10,000명 이상", "+10.50%p", "20.50%", "100,450,000원", "1,205,400,000원"]);
  assert.match(html, /10,000명 이상에서는 달성 보너스 0.50%p를 더해 총 20.50%/);
  assert.match(html, /그 이상의 실적에 대한 추가 보너스는 별도 협의합니다/);
  assert.match(html, /각 단계의 최소 고객이/);
  assert.match(html, /표의 금액은 세전입니다/);
  assert.match(html, /고객 수에 따라 자동 적용되지 않습니다/);
  assert.match(html, /추가 보너스는 성과 검토 후 승인되며 자동 적용되지 않습니다/);
  assert.match(html, /멤버십은 자동 갱신되지 않으며/);
  assert.match(html, /세전 추정 수수료로 급여나 수익을 보장하지 않습니다/);
});
