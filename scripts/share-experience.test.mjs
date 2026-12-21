import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function compile(file, imports = {}) {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => id in imports ? imports[id] : require(id), module, module.exports);
  return module.exports;
}

test("sharing presents compact actions without a preview", () => {
  const { default: ShareButton } = compile("../src/app/share-button.tsx", {
    "./share-button.module.css": { __esModule: true, default: {} },
  });
  const html = renderToStaticMarkup(React.createElement(ShareButton, {
    title: "테스트", description: "설명", path: "/partner",
  }));
  assert.match(html, />공유<\/button>/);
  assert.match(html, /링크 복사/);
  assert.doesNotMatch(html, /미리보기|인스타그램|스토리·릴스|게시물 문구/);
});

test("Instagram cards use the requested content and reject unknown types and stories", async () => {
  let rendered;
  class ImageResponse extends Response {
    constructor(element, options) {
      super("image", { headers: options.headers });
      rendered = { html: renderToStaticMarkup(element), ...options };
    }
  }
  const stories = compile("../src/app/marriage-stories/stories-data.ts");
  const route = compile("../src/app/api/share/instagram/route.tsx", {
    "next/og": { ImageResponse },
    "../../../marriage-stories/stories-data": stories,
  });
  for (const [query, expected] of [
    ["type=partner", "평생 커미션"],
    ["type=referral", "좋은 인연"],
    ["type=fair", "결혼 준비"],
    ["type=stories", "함께하는 삶"],
    [`type=story&slug=${stories.stories[0].slug}`, stories.stories[0].title],
  ]) {
    for (const [format, height] of [["feed", 1350], ["story", 1920]]) {
      const response = await route.GET(new Request(`https://example.test/api/share/instagram?${query}&format=${format}`));
      assert.equal(response.status, 200);
      assert.equal(rendered.width, 1080);
      assert.equal(rendered.height, height);
      assert.ok(rendered.html.includes(expected));
      assert.match(response.headers.get("content-disposition"), new RegExp(`^attachment;.*${format}\\.png`));
      const preview = await route.GET(new Request(`https://example.test/api/share/instagram?${query}&format=${format}&preview=1`));
      assert.match(preview.headers.get("content-disposition"), /^inline/);
    }
  }
  const defaultFormat = await route.GET(new Request("https://example.test/api/share/instagram?type=partner"));
  assert.equal(defaultFormat.status, 200);
  assert.equal(rendered.height, 1350);
  assert.match(defaultFormat.headers.get("content-disposition"), /^attachment/);
  assert.equal((await route.GET(new Request("https://example.test/api/share/instagram?type=partner&format=wide"))).status, 400);
  for (const query of ["type=other", "type=story&slug=missing", ""]) {
    assert.equal((await route.GET(new Request(`https://example.test/api/share/instagram?${query}`))).status, 404);
  }
});
