import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin, recordAdminAction } from "../../../../lib/admin";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { getCurrentUser } from "../../../../lib/session";

async function authorize(request:Request) {
  if (!isTrustedMutationRequest(request)) return {error:NextResponse.json({error:"잘못된 요청입니다."},{status:403})};
  const user = await getCurrentUser();
  if (!user) return {error:NextResponse.json({error:"로그인이 필요합니다."},{status:401})};
  if (!isAdmin(user)) return {error:NextResponse.json({error:"관리자 권한이 필요합니다."},{status:403})};
  return {user};
}

export function OPTIONS() { return new NextResponse(null,{status:403}); }

export async function POST(request:Request) {
  const auth = await authorize(request);
  if (auth.error) return auth.error;
  const body = await request.json().catch(()=>null) as {question?:unknown;keywords?:unknown;answer?:unknown}|null;
  if (!body || typeof body.question !== "string" || !body.question.trim() || body.question.length > 200 ||
      typeof body.answer !== "string" || !body.answer.trim() || body.answer.length > 2000 ||
      typeof body.keywords !== "string" || body.keywords.length > 200) {
    return NextResponse.json({error:"질문, 키워드와 답변을 확인해 주세요."},{status:400});
  }
  const keywords = body.keywords.split(",").map(value=>value.trim()).filter(Boolean);
  if (!keywords.length || keywords.length > 10 || keywords.some(value=>value.length > 40)) {
    return NextResponse.json({error:"키워드는 쉼표로 구분하여 1~10개 입력해 주세요."},{status:400});
  }
  const database = getDatabase();
  const id = randomUUID();
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("INSERT INTO support_knowledge (id,question,keywords,answer,created_at) VALUES (?, ?, ?, ?, ?)")
      .run(id,body.question.trim(),keywords.join(","),body.answer.trim(),new Date().toISOString());
    recordAdminAction(auth.user.id,"support_answer_created","support_knowledge",id);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return NextResponse.json({ok:true});
}

export async function PATCH(request:Request) {
  const auth = await authorize(request);
  if (auth.error) return auth.error;
  const body = await request.json().catch(()=>null) as {id?:unknown;active?:unknown}|null;
  if (!body || typeof body.id !== "string" || body.id.length > 100 || typeof body.active !== "boolean") {
    return NextResponse.json({error:"답변 상태를 확인해 주세요."},{status:400});
  }
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    const updated = database.prepare("UPDATE support_knowledge SET active = ? WHERE id = ?").run(body.active?1:0,body.id);
    if (!updated.changes) {database.exec("ROLLBACK");return NextResponse.json({error:"답변을 찾을 수 없습니다."},{status:404});}
    recordAdminAction(auth.user.id,"support_answer_status","support_knowledge",body.id,{active:body.active});
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return NextResponse.json({ok:true});
}

export async function DELETE(request:Request) {
  const auth = await authorize(request);
  if (auth.error) return auth.error;
  const body = await request.json().catch(()=>null) as {id?:unknown;kind?:unknown}|null;
  if (!body || typeof body.id !== "string" || body.id.length > 100 || (body.kind !== "feedback" && body.kind !== "knowledge")) {
    return NextResponse.json({error:"삭제할 항목을 확인해 주세요."},{status:400});
  }
  const database = getDatabase();
  const table = body.kind === "feedback" ? "support_feedback" : "support_knowledge";
  database.exec("BEGIN IMMEDIATE");
  try {
    const deleted = database.prepare(`DELETE FROM ${table} WHERE id = ?`).run(body.id);
    if (!deleted.changes) {database.exec("ROLLBACK");return NextResponse.json({error:"항목을 찾을 수 없습니다."},{status:404});}
    recordAdminAction(auth.user.id,"support_item_deleted",table,body.id);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return NextResponse.json({ok:true});
}
