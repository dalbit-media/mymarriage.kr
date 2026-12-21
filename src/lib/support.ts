import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { membershipPlans, partnerCommissionRate } from "./payment-plans";
import { getRuntimeSetting } from "./runtime-settings";
import { supportScripts } from "./support-scripts";

type Entry = { question:string;keywords:string;answer:string };
const supportTopics = ["파트너 프로그램","멤버십과 결제","프로필 이용","가입과 로그인","매칭과 대화","안전한 만남","연애나 만남에 대한 불안","결혼 고민","서비스 이용"] as const;
type SupportTopic = (typeof supportTopics)[number];
const normalized = (value:string) => value.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[\s\p{P}\p{S}]+/gu,"");

export function findSupportAnswer(database:DatabaseSync, message:string) {
  const custom = database.prepare("SELECT question, keywords, answer FROM support_knowledge WHERE active = 1 ORDER BY created_at DESC").all() as Entry[];
  const input = normalized(message);
  const exactReviewed = custom.find(entry => input === normalized(entry.question));
  if (exactReviewed) return exactReviewed.answer;
  const scripts = supportScripts();
  const informal = (value:string) => value.length > 4 && value.endsWith("요") ? value.slice(0,-1) : value;
  const matchesScript = (entry:(typeof scripts)[number]) =>
    entry.questions.some(question=>informal(normalized(question))===informal(input)) ||
    entry.patterns?.some(pattern=>pattern.test(input));
  const priorityMatch = scripts.find(entry=>entry.priority && matchesScript(entry));
  if (priorityMatch) return priorityMatch.answer;
  const reviewed = custom.find(entry => {
    const keywords = entry.keywords.split(",").map(word=>normalized(word)).filter(Boolean);
    return keywords.length > 0 && keywords.every(word=>input.includes(word));
  });
  if (reviewed) return reviewed.answer;
  const exact = scripts.find(entry=>entry.questions.some(question=>normalized(question)===input));
  if (exact) return exact.answer;
  const matches = scripts.filter(matchesScript);
  const answers = new Set(matches.map(entry=>entry.answer));
  return answers.size===1 ? matches[0].answer : null;
}

export function needsHumanSupport(message:string) {
  return /환불|결제.?오류|결제.?실패|신고|탈퇴|개인정보|계정.?복구|취소/i.test(message);
}

export function immediateSafetyAnswer(message:string) {
  if (!/때렸|폭력|폭행|협박|위협|죽이겠|살해|(?:상대에게|배우자에게|남자친구에게|여자친구에게).{0,8}(?:맞았|맞고)/i.test(message)) return null;
  return "위험한 상황이라면 안전한 곳으로 이동하고 믿을 수 있는 사람에게 알려 주세요. 즉각적인 위험이 있다면 112에 연락해 주세요.";
}

export function supportTopic(message:string):SupportTopic {
  if (/파트너|수수료|커미션|partner/i.test(message)) return "파트너 프로그램";
  if (/결제|요금|가격|멤버십|할인|payment/i.test(message)) return "멤버십과 결제";
  if (/프로필|사진|profile/i.test(message)) return "프로필 이용";
  if (/가입|로그인|계정|login/i.test(message)) return "가입과 로그인";
  if (/안전|사기|송금|금전|위협|불편/i.test(message)) return "안전한 만남";
  if (/연애|소개팅|결혼|만남|인연/.test(message) && /불안|긴장|두렵|두려|걱정|자신\s*(?:이\s*)?없|위축/.test(message)) return "연애나 만남에 대한 불안";
  if (/매칭|인연|상대|대화|메시지|답장|소개팅|만남|데이트/i.test(message)) return "매칭과 대화";
  if (/결혼|가치관|재혼|연애|배우자/i.test(message)) return "결혼 고민";
  return "서비스 이용";
}

export function supportFallbackAnswer(message:string, recentAnswers:string[]) {
  const topic = supportTopic(message);
  const opening = topic==="매칭과 대화" || topic==="결혼 고민" || topic==="연애나 만남에 대한 불안"
    ? "인연을 찾는 과정에서 고민이 있으시군요. 어떤 점이 가장 마음에 걸리시는지 조금 더 들려주실 수 있을까요?"
    : topic==="프로필 이용"
      ? "프로필에 대해 궁금하신 점이 있으시군요. 작성, 사진, 공개 범위 중 어떤 부분인지 알려주실 수 있을까요?"
      : topic==="멤버십과 결제"
        ? "멤버십은 1개월권, 3개월권, 6개월권이 있어요. 이용 기능이나 요금 중 어떤 점이 궁금하신가요?"
        : topic==="가입과 로그인"
          ? "가입이나 로그인에 관해 도와드릴게요. 어떤 단계에서 어려움을 겪고 계신가요?"
          : topic==="파트너 프로그램"
            ? "파트너 프로그램이 궁금하시군요. 가입 방법과 커미션 중 어떤 점을 안내해 드릴까요?"
            : "말씀해 주셔서 고마워요. 제가 더 잘 도와드릴 수 있도록 궁금한 상황을 조금만 더 들려주시겠어요?";
  const options = [
    opening,
    "제가 앞선 말씀을 충분히 이해하지 못했네요. 마음에 걸리는 점을 편한 말로 조금 더 알려주실래요?",
    "계속 원하는 답을 드리지 못해 죄송해요. 더 자세한 도움이 필요하시면 고객센터에도 문의해 주세요.",
    "말씀하신 고민을 제대로 돕고 싶어요. 지금 가장 궁금한 점 한 가지만 짚어 주실 수 있을까요?",
  ];
  return options.find(answer=>!recentAnswers.includes(answer)) ?? options[0];
}

export async function requestSupportAI(topic:SupportTopic) {
  if (!supportTopics.includes(topic)) throw new Error("Invalid support topic");
  const apiKey = getRuntimeSetting("OPENROUTER_API_KEY").trim();
  const model = getRuntimeSetting("OPENROUTER_MODEL").trim();
  if (!apiKey || !model) throw new Error("OpenRouter support is enabled without an API key or model");
  const facts = `나의결혼은 회원이 익명 프로필로 직접 인연을 찾는 결혼 매칭 서비스입니다. 가입과 프로필 작성은 무료이며 사진·상세 프로필과 관심 표현 등은 유료 멤버십 기능입니다. 멤버십은 1개월 ${membershipPlans["1month"].price.toLocaleString("ko-KR")}원, 3개월 ${membershipPlans["3months"].price.toLocaleString("ko-KR")}원, 6개월 ${membershipPlans["6months"].price.toLocaleString("ko-KR")}원이며 자동 갱신되지 않습니다. 프로모션 코드는 기간 할인 후 추가 적용됩니다. 서로 연결된 인연과 메시지를 나눌 수 있습니다. 승인된 유료 결제는 코드 사용 시 코드 파트너에게, 코드 없이 결제하면 기존 소개 파트너에게 최소 ${partnerCommissionRate * 100}% 커미션이 적립되며 수익은 보장되지 않습니다. 온라인 박람회의 광고 관리는 현재 브라우저에만 저장되는 데모입니다. 개별 계정·결제 문제는 고객센터에서 확인합니다.`;
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method:"POST",
    headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"},
    body:JSON.stringify({
      model,
      messages:[
        {role:"system",content:"당신은 나의결혼의 디지털 상담 도우미 나결입니다. 따뜻하고 존중하는 한국어 존댓말로 1~3문장 답하세요. 실제 사람인 척하지 마세요. 사용자 질문 원문이나 이전 대화는 받지 못하며 주제만 알고 있습니다. 걱정이나 불안에 관한 주제라면 먼저 그 마음에 공감하고, 부담 없이 이야기할 수 있는 질문 하나를 건네세요. 사용자의 외모나 가치를 평가하거나 만남의 결과를 보장하지 마세요. 질문의 구체적인 내용을 아는 척하지 말고, 관련 있을 때만 제공된 공개 사실을 사용하세요. 요청하지 않은 서비스 홍보나 유료 멤버십 안내를 하지 마세요. 정책·결과를 추측하거나 개인정보나 결제정보를 요구하지 마세요. 개별 계정, 결제 문제나 위험 상황은 고객센터에 문의하도록 안내하세요."},
        {role:"user",content:`문의 주제: ${topic}\n공개 안내:\n${facts}`},
      ],
      max_tokens:300,
      temperature:0.2,
      provider:{data_collection:"deny"},
    }),
    signal:AbortSignal.timeout(12000),
    cache:"no-store",
  });
  if (!response.ok) throw new Error(`OpenRouter support request failed (${response.status})`);
  const payload = await response.json() as {choices?:{message?:{content?:unknown}}[]};
  const answer = payload.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw new Error("OpenRouter returned an empty support response");
  return answer.trim().slice(0,2000);
}

export function supportDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}

export function supportLimit(key:"SUPPORT_FREE_DAILY_LIMIT"|"SUPPORT_AI_DAILY_LIMIT") {
  const raw = getRuntimeSetting(key);
  const limit = Number(raw);
  const min = key === "SUPPORT_FREE_DAILY_LIMIT" ? 1 : 0;
  const max = key === "SUPPORT_FREE_DAILY_LIMIT" ? 100 : 500;
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(limit) || limit < min || limit > max) throw new Error(`Invalid ${key} setting`);
  return limit;
}

export function purgeSupportData(database:DatabaseSync, now = new Date()) {
  database.prepare("DELETE FROM support_feedback WHERE created_at < ?").run(new Date(now.getTime()-30*24*60*60*1000).toISOString());
  database.prepare("DELETE FROM support_conversations WHERE created_at < ?").run(new Date(now.getTime()-30*24*60*60*1000).toISOString());
  database.prepare("DELETE FROM support_usage WHERE day < ?").run(supportDay(new Date(now.getTime()-7*24*60*60*1000)));
  database.prepare("DELETE FROM support_ai_usage WHERE day < ?").run(supportDay(new Date(now.getTime()-7*24*60*60*1000)));
}
