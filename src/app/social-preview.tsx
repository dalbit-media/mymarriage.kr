/* eslint-disable @next/next/no-img-element -- ImageResponse requires native image elements. */
import type { Metadata } from "next";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { siteName } from "./site-config";

export const socialImageSize = { width: 1200, height: 630 };

export function socialMetadata({
  title,
  description,
  path,
  imagePath = "/opengraph-image",
}: {
  title: string;
  description: string;
  path: string;
  imagePath?: string;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const image = { url: imagePath, ...socialImageSize, alt: `${title} · ${siteName}`, type: "image/png" };
  return {
    openGraph: { title, description, url: path, type: "website", locale: "ko_KR", siteName, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

async function loadPhoto(url: string) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "force-cache" });
    if (!response.ok) throw new Error(`Image request returned ${response.status}`);
    const type = response.headers.get("content-type")?.split(";")[0];
    if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type)) {
      throw new Error(`Unsupported preview image type: ${type}`);
    }
    return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`;
  } catch (error) {
    console.error("[social-preview] Could not load public cover image", url, error);
    return undefined;
  }
}

export async function renderSocialPreview({
  title,
  description,
  label,
  image,
  note,
  dark = false,
}: {
  title: string;
  description: string;
  label: string;
  image: string;
  note: string;
  dark?: boolean;
}) {
  const [font, logo, photo] = await Promise.all([
    readFile(join(process.cwd(), "public", "fonts", "GowunBatang-Regular.ttf")),
    readFile(join(process.cwd(), "public", "brand-mark.svg")),
    loadPhoto(image),
  ]);
  const ink = dark ? "#fffdf9" : "#303932";
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: dark ? "#303932" : "#fffdf9", color: ink, fontFamily: "Gowun Batang" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 740, padding: 48 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30 }}>
          <img src={`data:image/svg+xml;base64,${logo.toString("base64")}`} alt="" width={42} height={42} />
          <span>{siteName}</span>
        </div>
        <div style={{ display: "flex", marginTop: 32, color: dark ? "#f1b7a6" : "#bf614d", fontSize: 22 }}>{label}</div>
        <div style={{ display: "flex", marginTop: 18, fontSize: title.length > 32 ? 46 : 60, lineHeight: 1.25 }}>{title}</div>
        <div style={{ display: "flex", marginTop: 22, color: dark ? "#d9dfd9" : "#726d65", fontSize: 25, lineHeight: 1.5 }}>{description}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", paddingTop: 24, borderTop: `1px solid ${dark ? "#607064" : "#e4ddd3"}`, fontSize: 20 }}>
          <span>{note}</span><span style={{ color: dark ? "#f1b7a6" : "#bf614d" }}>자세히 보기 →</span>
        </div>
      </div>
      <div style={{ display: "flex", position: "relative", width: 460, height: 630, background: dark ? "#708775" : "#e8dfd1", overflow: "hidden" }}>
        {photo ? <img src={photo} alt="" width={460} height={630} style={{ objectFit: "cover" }} /> :
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", color: ink, fontSize: 44 }}>좋은 인연의 시작</div>}
        <div style={{ display: "flex", position: "absolute", bottom: 32, left: 28, right: 28, padding: "18px 22px", background: "#fffdf9", color: "#303932", fontSize: 22 }}>{siteName} · {label}</div>
      </div>
    </div>,
    { ...socialImageSize, fonts: [{ name: "Gowun Batang", data: font, weight: 400, style: "normal" }] },
  );
}
