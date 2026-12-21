import { NextResponse } from "next/server";
import { clearSession, getCurrentUser } from "../../../../lib/session";

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE() {
  await clearSession();
  return NextResponse.json({ ok: true });
}
