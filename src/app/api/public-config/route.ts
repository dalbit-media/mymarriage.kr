import { NextResponse } from "next/server";
import { getPublicRuntimeSettings } from "../../../lib/runtime-settings";

export async function GET() {
  return NextResponse.json(getPublicRuntimeSettings(), { headers: { "Cache-Control": "no-store" } });
}
