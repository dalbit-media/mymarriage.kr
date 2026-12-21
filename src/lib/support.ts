import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { membershipPlans, partnerCommissionRate } from "./payment-plans";
import { getRuntimeSetting } from "./runtime-settings";

type Entry = { question:string;keywords:string;answer:string };
const supportTopics = ["파트너 프로그램","멤버십과 결제","프로필 이용","가입과 로그인","서비스 이용"] as const;
type SupportTopic = (typeof supportTopics)[number];
const normalized = (value:string) => value.toLocaleLowerCase("ko-KR").replace(/[\s.,!?？。]+/g,"");

export function builtInSupportAnswers():Entry[] {
  const prices = `멤버십은 1개월 ${membershipPlans["1month"].price.toLocaleString("ko-KR")}원, 3개월 ${membershipPlans["3months"].price.toLocaleString("ko-KR")}원입니다. 1회 결제이며 자동 갱신되지 않습니다.`;
  const partner = `파트너로 연결된 고객이 유료 결제할 때마다 최소 ${partnerCommissionRate * 100}% 커미션이 적립됩니다. 추가 우대는 성과 검토 후 승인되며 자동 적용되지 않습니다.`;
  return [
    {question:"멤버십 가격이 얼마인가요?",keywords:"멤버십,가격",answer:prices},
    {question:"이용 요금이 궁금해요",keywords:"요금",answer:prices},
    {question:"자동으로 결제되나요?",keywords:"자동,결제",answer:"멤버십은 1회 결제이며 자동 갱신되지 않습니다. 다시 이용하려면 새로 결제해야 합니다."},
    {question:"파트너 커미션은 얼마인가요?",keywords:"파트너,커미션",answer:partner},
    {question:"파트너 수수료는 얼마인가요?",keywords:"파트너,수수료",answer:partner},
    {question:"파트너는 어떻게 가입하나요?",keywords:"파트너,가입",answer:"파트너 안내 페이지에서 계정을 만들거나 로그인한 뒤 파트너 등록을 완료하면 소개 링크를 받을 수 있습니다."},
    {question:"프로모션 코드는 어떻게 쓰나요?",keywords:"프로모션,코드",answer:"멤버십 결제창에서 프로모션 코드를 입력하고 적용을 누르면 할인과 결제 예정 금액을 확인할 수 있습니다."},
    {question:"프로필은 어떻게 작성하나요?",keywords:"프로필,작성",answer:"프로필 페이지에서 익명 프로필을 작성할 수 있습니다. 일부 상세 정보와 관심 표현은 유료 멤버십이 필요합니다."},
  ];
}

export function findSupportAnswer(database:DatabaseSync, message:string) {
  const custom = database.prepare("SELECT question, keywords, answer FROM support_knowledge WHERE active = 1 ORDER BY created_at DESC").all() as Entry[];
  const input = normalized(message);
  return [...custom,...builtInSupportAnswers()].find(entry => {
    const keywords = entry.keywords.split(",").map(word=>normalized(word)).filter(Boolean);
    return input === normalized(entry.question) || (keywords.length > 0 && keywords.every(word=>input.includes(word)));
  })?.answer ?? null;
}

export function needsHumanSupport(message:string) {
  return /환불|결제.?오류|결제.?실패|신고|탈퇴|개인정보|계정.?복구|취소/i.test(message);
}

export function supportTopic(message:string):SupportTopic {
  if (/파트너|수수료|커미션|partner/i.test(message)) return "파트너 프로그램";
  if (/결제|요금|가격|멤버십|할인|payment/i.test(message)) return "멤버십과 결제";
  if (/프로필|사진|profile/i.test(message)) return "프로필 이용";
  if (/가입|로그인|계정|login/i.test(message)) return "가입과 로그인";
  return "서비스 이용";
}

export async function requestSupportAI(topic:SupportTopic) {
  if (!supportTopics.includes(topic)) throw new Error("Invalid support topic");
  const apiKey = getRuntimeSetting("OPENROUTER_API_KEY").trim();
  const model = getRuntimeSetting("OPENROUTER_MODEL").trim();
  if (!apiKey || !model) throw new Error("OpenRouter support is enabled without an API key or model");
  const facts = builtInSupportAnswers().map(entry=>`${entry.question} ${entry.answer}`).join("\n");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method:"POST",
    headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"},
    body:JSON.stringify({
      model,
      messages:[
        {role:"system",content:"한국어 고객지원 안내원입니다. 제공된 공개 사실만 이용하고 정책을 추측하지 마세요. 사용자 질문 원문은 받지 못합니다. 주제에 관한 짧은 일반 안내를 하고 구체적인 질문을 다시 요청하세요. 개인 정보나 결제 정보를 요구하지 마세요."},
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
  database.prepare("DELETE FROM support_usage WHERE day < ?").run(supportDay(new Date(now.getTime()-7*24*60*60*1000)));
  database.prepare("DELETE FROM support_ai_usage WHERE day < ?").run(supportDay(new Date(now.getTime()-7*24*60*60*1000)));
}
