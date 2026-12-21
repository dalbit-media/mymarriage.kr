import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { getRuntimeSetting } from "../../../../lib/runtime-settings";
import { purgeSupportData } from "../../../../lib/support";
import { supportConversationIdPattern } from "../../../../lib/support-conversations";
import { getSupportIdentity, setSupportCookie, supportConversationOwner } from "../../../../lib/support-identity";

export function OPTIONS() { return new NextResponse(null,{status:403}); }

export async function POST(request:Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({error:"잘못된 요청입니다."},{status:403});
  if (getRuntimeSetting("SUPPORT_ENABLED") !== "true") return NextResponse.json({error:"현재 고객지원을 사용할 수 없습니다."},{status:503});
  const body = await request.json().catch(()=>null) as {action?:unknown;consentVersion?:unknown;id?:unknown;rating?:unknown}|null;
  if (!body || body.consentVersion!==2 || (body.action!=="consent" && body.action!=="rate")) return NextResponse.json({error:"동의와 요청을 확인해 주세요."},{status:400});
  if (body.action==="rate" && (typeof body.id!=="string" || !supportConversationIdPattern.test(body.id) || typeof body.rating!=="number" || !Number.isInteger(body.rating) || body.rating<1 || body.rating>5)) {
    return NextResponse.json({error:"1~5점의 평가를 선택해 주세요."},{status:400});
  }
  const identity = await getSupportIdentity();
  const owner = supportConversationOwner(identity);
  const database = getDatabase();
  purgeSupportData(database);
  const now = new Date().toISOString();
  if (body.action==="consent") {
    database.prepare(`
      INSERT INTO support_training_consent (owner,enabled,updated_at) VALUES (?,1,?)
      ON CONFLICT(owner) DO UPDATE SET enabled=1,updated_at=excluded.updated_at
    `).run(owner,now);
  } else {
    const updated = database.prepare(`
      UPDATE support_conversations SET rating=?,ended_at=?
      WHERE id=? AND owner=? AND ended_at IS NULL
        AND EXISTS (SELECT 1 FROM support_training_consent WHERE owner=? AND enabled=1)
    `).run(body.rating as number,now,body.id as string,owner,owner);
    if (!updated.changes) {
      const existing = database.prepare("SELECT rating FROM support_conversations WHERE id=? AND owner=? AND ended_at IS NOT NULL").get(body.id as string,owner) as {rating:number}|undefined;
      if (existing?.rating!==body.rating) return NextResponse.json({error:"대화를 평가할 수 없습니다. 대화 상태를 확인해 주세요."},{status:409});
    }
  }
  const response = NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  setSupportCookie(response,identity);
  return response;
}

export async function DELETE(request:Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({error:"잘못된 요청입니다."},{status:403});
  const identity = await getSupportIdentity();
  if (identity.newToken) return NextResponse.json({error:"저장된 대화의 기기를 확인하지 못했습니다. 고객센터에 문의해 주세요."},{status:409});
  const owner = supportConversationOwner(identity);
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("UPDATE support_training_consent SET enabled=0,updated_at=? WHERE owner=?").run(new Date().toISOString(),owner);
    database.prepare("DELETE FROM support_conversations WHERE owner=?").run(owner);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}
