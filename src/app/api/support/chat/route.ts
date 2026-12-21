import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { getRuntimeSetting } from "../../../../lib/runtime-settings";
import { findSupportAnswer, immediateSafetyAnswer, needsHumanSupport, purgeSupportData, requestSupportAI, supportDay, supportFallbackAnswer, supportLimit, supportTopic } from "../../../../lib/support";
import { recentSupportAnswers, recordSupportTurn, supportConversationIdPattern } from "../../../../lib/support-conversations";
import { getSupportIdentity, setSupportCookie, supportConversationOwner } from "../../../../lib/support-identity";

export function OPTIONS() { return new NextResponse(null,{status:403}); }

export async function POST(request:Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({error:"잘못된 요청입니다."},{status:403});
  if (getRuntimeSetting("SUPPORT_ENABLED") !== "true") return NextResponse.json({error:"현재 고객지원 채팅을 사용할 수 없습니다."},{status:503});
  const body = await request.json().catch(()=>null) as {message?:unknown;consent?:unknown;consentVersion?:unknown;conversationId?:unknown}|null;
  if (body?.consent !== true) return NextResponse.json({error:"고객지원 대화를 시작하려면 동의가 필요합니다."},{status:403,headers:{"Cache-Control":"no-store"}});
  if (!body || typeof body.message !== "string" || !body.message.trim() || body.message.length > 500) {
    return NextResponse.json({error:"질문은 1~500자로 입력해 주세요."},{status:400});
  }
  const message = body.message.trim();
  const identity = await getSupportIdentity();
  const training = body.consentVersion===2;
  if (body.consentVersion!==undefined && !training) return NextResponse.json({error:"동의 버전을 확인해 주세요."},{status:400});
  if (training && (typeof body.conversationId!=="string" || !supportConversationIdPattern.test(body.conversationId))) {
    return NextResponse.json({error:"대화 정보를 확인해 주세요."},{status:400});
  }
  const owner = training ? supportConversationOwner(identity) : "";
  if (training) {
    const active = getDatabase().prepare("SELECT enabled FROM support_training_consent WHERE owner=?").get(owner) as {enabled:number}|undefined;
    if (!active?.enabled) return NextResponse.json({error:"상담 개선을 위한 대화 저장 동의가 필요합니다."},{status:403});
  }
  let charged = false;
  let chargedDay = "";
  const reply = (value:Record<string,unknown>,status=200) => {
    if (training && typeof body.conversationId==="string") {
      try {
        const answer = typeof value.answer==="string" ? value.answer : typeof value.error==="string" ? value.error : "";
        const source = value.source==="script" || value.source==="ai" || value.source==="human" ? value.source : "error";
        recordSupportTurn(getDatabase(),owner,body.conversationId,message,answer,source);
      } catch (error) {
        console.error("Could not save consented support conversation",error);
        if (charged) {
          getDatabase().prepare("UPDATE support_usage SET count = MAX(count - 1, 0) WHERE subject = ? AND day = ?").run(identity.subject,chargedDay);
          charged=false;
        }
        const safety = immediateSafetyAnswer(message);
        const response = NextResponse.json({error:`${safety ? `${safety} ` : ""}대화를 저장하지 못했습니다. 다시 시도하거나 고객센터로 문의해 주세요.`},{status:503,headers:{"Cache-Control":"no-store"}});
        setSupportCookie(response,identity);
        return response;
      }
    }
    const response = NextResponse.json(value,{status,headers:{"Cache-Control":"no-store"}});
    setSupportCookie(response,identity);
    return response;
  };
  const safetyAnswer = immediateSafetyAnswer(message);
  if (safetyAnswer) return reply({answer:safetyAnswer,source:"script"});
  if (needsHumanSupport(message)) {
    return reply({answer:"이 문의는 정확한 확인이 필요합니다. 고객센터로 문의해 주세요. 결제 정보나 개인정보는 채팅에 입력하지 마세요.",source:"human"});
  }

  const database = getDatabase();
  const recent = training && typeof body.conversationId==="string" ? recentSupportAnswers(database,owner,body.conversationId) : [];
  const scripted = findSupportAnswer(database,message);
  const repeated = Boolean(scripted && scripted===recent[0]);
  const useAI = (!scripted || repeated) && getRuntimeSetting("SUPPORT_AI_ENABLED") === "true";
  const fallback = (warning:string) => reply({answer:supportFallbackAnswer(message,recent),source:"human",handoff:"community",warning});
  if ((!scripted || repeated) && !useAI) {
    return fallback("AI 상담이 꺼져 있거나 설정되지 않아 현재 사용할 수 없어요.");
  }
  if (useAI && (!getRuntimeSetting("OPENROUTER_API_KEY").trim() || !getRuntimeSetting("OPENROUTER_MODEL").trim())) {
    console.error("Customer support AI is enabled without an OpenRouter key or model");
    return fallback("AI 상담이 설정되지 않아 현재 사용할 수 없어요.");
  }
  const day = supportDay();
  let aiAvailable = false;
  database.exec("BEGIN IMMEDIATE");
  try {
    purgeSupportData(database);
    if (!identity.paid) {
      const limit = supportLimit("SUPPORT_FREE_DAILY_LIMIT");
      const result = database.prepare(`
        INSERT INTO support_usage (subject, day, count) VALUES (?, ?, 1)
        ON CONFLICT(subject, day) DO UPDATE SET count = count + 1 WHERE count < ?
      `).run(identity.subject,day,limit);
      if (!result.changes) {
        database.exec("ROLLBACK");
        return reply({error:"오늘의 무료 질문을 모두 사용했어요. 멤버십을 이용하거나 내일 다시 질문해 주세요. 결제·계정 관련 문의는 고객센터를 이용할 수 있습니다.",subscriptionRequired:true,handoff:"community"},429);
      }
    }
    if (useAI) {
      const limit = supportLimit("SUPPORT_AI_DAILY_LIMIT");
      if (limit > 0) {
        const result = database.prepare(`
          INSERT INTO support_ai_usage (day, count) VALUES (?, 1)
          ON CONFLICT(day) DO UPDATE SET count = count + 1 WHERE count < ?
        `).run(day,limit);
        aiAvailable = Boolean(result.changes);
      }
      if (!aiAvailable) {
        database.exec("ROLLBACK");
        return fallback("AI 상담의 오늘 이용 한도에 도달해 현재 사용할 수 없어요.");
      }
    }
    database.exec("COMMIT");
    charged=!identity.paid;chargedDay=day;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  if (scripted && !repeated) {
    const wantsAgent = /상담(?:사|원).{0,8}(?:연결|상담|문의)|(?:사람|운영팀).{0,8}(?:상담|연결)|고객센터.{0,8}(?:연결|연락)/.test(message);
    return reply(wantsAgent ? {answer:scripted,source:"script",handoff:"community"} : {answer:scripted,source:"script"});
  }
  try {
    const answer = await requestSupportAI(supportTopic(message));
    if (recent.includes(answer)) {
      if (charged) {database.prepare("UPDATE support_usage SET count = MAX(count - 1, 0) WHERE subject = ? AND day = ?").run(identity.subject,day);charged=false;}
      return fallback("AI가 같은 안내를 반복해 다른 방식의 도움이 필요해요.");
    }
    return reply({answer,source:"ai",handoff:"community"});
  } catch (error) {
    console.error("Customer support AI request failed",error);
    if (charged) {database.prepare("UPDATE support_usage SET count = MAX(count - 1, 0) WHERE subject = ? AND day = ?").run(identity.subject,day);charged=false;}
    return fallback("AI 안내를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
}
