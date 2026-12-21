import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(path) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(require, compiled, compiled.exports);
  return compiled.exports;
}

test("all built-in fair images are allowed by the optimizer", () => {
  const { seedAds } = load("../src/app/online-fair/fair-data.ts");
  const config = load("../next.config.ts").default;
  const { hasRemoteMatch } = require("next/dist/shared/lib/match-remote-pattern");
  for (const ad of seedAds) {
    assert.ok(hasRemoteMatch([], config.images.remotePatterns, new URL(ad.image)), `${ad.title}: ${ad.image}`);
  }
  assert.equal(hasRemoteMatch([], config.images.remotePatterns, new URL("https://wedding.seoulwomen.or.kr/unrelated/image.jpg")), false);
});

test("responsive images use lazy srcsets while uploaded data stays direct", () => {
  const ResponsiveImage = load("../src/app/responsive-image.tsx").default;
  const common = { alt: "test image", sizes: "50vw" };
  const optimized = renderToStaticMarkup(React.createElement(ResponsiveImage, { ...common, src: "/example.jpg" }));
  assert.match(optimized, /loading="lazy"/);
  assert.match(optimized, /srcSet="[^"]*\/_next\/image/);
  assert.match(optimized, /sizes="50vw"/);
  const uploaded = renderToStaticMarkup(React.createElement(ResponsiveImage, { ...common, src: "data:image/png;base64,abc", fit: "contain", unoptimized: true }));
  assert.match(uploaded, /src="data:image\/png;base64,abc"/);
  assert.match(uploaded, /object-fit:contain/);
  assert.doesNotMatch(uploaded, /\/_next\/image/);
});
