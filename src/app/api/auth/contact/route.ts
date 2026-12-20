import { compare, hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase, mapUser } from "../../../../lib/database";
import { createSession } from "../../../../lib/session";
import { cookies } from "next/headers";
import { recordReferral, referralCookieName } from "../../../../lib/referrals";

type ContactRequest = { action?: unknown; identifier?: unknown; password?: unknown };

function normalizeContact(value: string) {
  const trimmed = value.trim();
  if (trimmed.includes("@")) return { email: trimmed.toLowerCase(), phone: null };
  return { email: null, phone: trimmed.replace(/[\s()-]/g, "") };
}

function isValidContact(email: string | null, phone: string | null) {
  return email ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) : Boolean(phone && /^\+?\d{9,15}$/.test(phone));
}

export async function POST(request: Request) {
  let body: ContactRequest;
  try { body = await request.json() as ContactRequest; } catch { return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 }); }
  const action = body.action === "login" ? "login" : "signup";
  const identifier = typeof body.identifier === "string" ? body.identifier : "";
  const password = typeof body.password === "string" ? body.password : "";
  const { email, phone } = normalizeContact(identifier);
  if (!isValidContact(email, phone)) return NextResponse.json({ error: "올바른 이메일 또는 휴대전화 번호를 입력해 주세요." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "비밀번호는 8자 이상이어야 합니다." }, { status: 400 });

  const database = getDatabase();
  const existing = database.prepare("SELECT * FROM users WHERE email = ? OR phone = ?").get(email, phone) as Record<string, unknown> | undefined;
  if (action === "signup") {
    if (existing) return NextResponse.json({ error: "이미 가입된 연락처입니다. 로그인해 주세요." }, { status: 409 });
    const id = randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hash(password, 12);
    const cookieStore = await cookies();
    database.exec("BEGIN");
    try {
      database.prepare("INSERT INTO users (id, email, phone, password_hash, auth_provider, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, email, phone, passwordHash, email ? "email" : "phone", now);
      recordReferral(id, cookieStore.get(referralCookieName)?.value);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
    cookieStore.delete(referralCookieName);
    await createSession(id);
    return NextResponse.json({ user: { id, email, phone, authProvider: email ? "email" : "phone", createdAt: now } }, { status: 201 });
  }

  if (!existing?.password_hash || !await compare(password, String(existing.password_hash))) return NextResponse.json({ error: "연락처 또는 비밀번호를 확인해 주세요." }, { status: 401 });
  const user = mapUser(existing);
  await createSession(user.id);
  return NextResponse.json({ user });
}