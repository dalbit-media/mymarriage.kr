import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { getRuntimeSetting } from "../../../../lib/runtime-settings";
import { purgeSupportData } from "../../../../lib/support";
import { getSupportIdentity, setSupportCookie } from "../../../../lib/support-identity";

export function OPTIONS() { return new NextResponse(null,{status:403}); }

export async function POST(request:Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({error:"잘못된 요청입니다."},{status:403});
  if (getRuntimeSetting("SUPPORT_ENABLED") !== "true") return NextResponse.json({error:"현재 고객지원을 사용할 수 없습니다."},{status:503});
  const body = await request.json().catch(()=>null) as {question?:unknown;answer?:unknown;consent?:unknown}|null;
  if (!body || body.consent !== true || typeof body.question !== "string" || !body.question.trim() || body.question.length > 500 ||
      typeof body.answer !== "string" || !body.answer.trim() || body.answer.length > 2000) {
    return NextResponse.json({error:"제공할 질문과 답변 및 동의를 확인해 주세요."},{status:400});
  }
  const identity = await getSupportIdentity();
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    purgeSupportData(database);
    const since = new Date(Date.now()-24*60*60*1000).toISOString();
    const own = database.prepare("SELECT COUNT(*) AS count FROM support_feedback WHERE subject = ? AND created_at >= ?").get(identity.subject,since) as {count:number};
    const total = database.prepare("SELECT COUNT(*) AS count FROM support_feedback").get() as {count:number};
    if (own.count >= 3 || total.count >= 5000) {
      database.exec("ROLLBACK");
      const response = NextResponse.json({error:"현재 더 이상 대화를 제공할 수 없습니다. 나중에 다시 시도해 주세요."},{status:429});
      setSupportCookie(response,identity);
      return response;
    }
    database.prepare("INSERT INTO support_feedback (id, subject, question, answer, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(randomUUID(),identity.subject,body.question.trim(),body.answer.trim(),new Date().toISOString());
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  const response = NextResponse.json({ok:true});
  setSupportCookie(response,identity);
  return response;
}
