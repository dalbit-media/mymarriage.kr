import { clearSession } from "../../../../lib/session";

export async function POST() {
  await clearSession();
  return new Response(null, { status: 303, headers: { Location: "/" } });
}