import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import nextServer from "next/server.js";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(path, imports = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    if (id === "server-only") return {};
    return id in imports ? imports[id] : require(id);
  }, compiled, compiled.exports);
  return compiled.exports;
}

function request(path, method, body, headers = {}) {
  return new Request(`http://internal.test${path}`, {
    method, headers: { origin: "https://public.test", "sec-fetch-site": "same-origin", "x-mymarriage-request": "1", "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("unlimited scripted chat, capped AI fallback, and consented feedback", async () => {
  const db = new DatabaseSync(":memory:");
  const oldDatabase = globalThis.matchmakerDatabase;
  const oldVersion = globalThis.matchmakerDatabaseSchemaVersion;
  const oldFetch = globalThis.fetch;
  const oldError = console.error;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    globalThis.matchmakerDatabaseSchemaVersion = 14;
    database.getDatabase();
    const plans = load("../src/lib/payment-plans.ts");
    const values = {
      SUPPORT_ENABLED:"true", SUPPORT_AI_ENABLED:"false", SUPPORT_FREE_DAILY_LIMIT:"2", SUPPORT_AI_DAILY_LIMIT:"1",
      OPENROUTER_API_KEY:"fixture-key", OPENROUTER_MODEL:"upstage/solar-mini-4-5",
    };
    const settings = {getRuntimeSetting:key=>values[key]??""};
    const scripts = load("../src/lib/support-scripts.ts", { "./payment-plans":plans });
    const support = load("../src/lib/support.ts", { "./payment-plans":plans, "./support-scripts":scripts, "./runtime-settings":settings });
    const conversations = load("../src/lib/support-conversations.ts",{"./support":support});
    const mutation = load("../src/lib/mutation-request.ts");
    let identity = {subject:"visitor:one",paid:false,token:"fixture",newToken:false};
    let identityChecks = 0;
    const identityModule = {getSupportIdentity:async()=>{identityChecks++;return identity;},setSupportCookie:()=>{},supportConversationOwner:value=>value.token};
    const chat = load("../src/app/api/support/chat/route.ts", {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":mutation,
      "../../../../lib/runtime-settings":settings, "../../../../lib/support":support, "../../../../lib/support-identity":identityModule,
      "../../../../lib/support-conversations":conversations,
    });
    const feedback = load("../src/app/api/support/feedback/route.ts", {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":mutation,
      "../../../../lib/runtime-settings":settings, "../../../../lib/support":support, "../../../../lib/support-identity":identityModule,
    });
    let currentUser = {id:"admin"};
    const actions = [];
    const admin = load("../src/app/api/admin/support/route.ts", {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":mutation,
      "../../../../lib/session":{getCurrentUser:async()=>currentUser},
      "../../../../lib/admin":{isAdmin:user=>user.id==="admin",recordAdminAction:(...args)=>actions.push(args)},
    });
    const create = body=>admin.POST(request("/api/admin/support","POST",body));
    const ask = message=>chat.POST(request("/api/support/chat","POST",{message,consent:true}));
    assert.equal(chat.OPTIONS().status,403);
    assert.equal(feedback.OPTIONS().status,403);
    assert.equal(admin.OPTIONS().status,403);
    assert.equal((await chat.POST(request("/api/support/chat","POST",{message:"요금"},{"sec-fetch-site":"cross-site"}))).status,403);
    for (const consent of [undefined,false,"true"]) {
      const response = await chat.POST(request("/api/support/chat","POST",{message:"이용 요금이 궁금해요",consent}));
      assert.equal(response.status,403);
      assert.match((await response.json()).error,/동의/);
    }
    assert.equal((await chat.POST(request("/api/support/chat","POST",{message:"환불 문의"}))).status,403);
    assert.equal((await chat.POST(request("/api/support/chat","POST",{message:"상대가 때렸어요",consent:false}))).status,403);
    assert.equal(identityChecks,0);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_usage").get().count,0);
    const unanswered = await (await ask("아직 모르는 질문이에요")).json();
    assert.equal(unanswered.source,"human");
    assert.equal(unanswered.handoff,"community");
    assert.match(unanswered.answer,/말씀해 주셔서/);
    assert.equal(unanswered.warning,undefined);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_usage").get().count,0);
    const membershipFallback = await (await ask("멤버십에 관한 다른 궁금증")).json();
    assert.match(membershipFallback.answer,/1개월권.*3개월권/);
    assert.equal(membershipFallback.warning,undefined);
    currentUser = null;
    assert.equal((await create({})).status,401);
    currentUser = {id:"client"};
    assert.equal((await create({})).status,403);
    currentUser = {id:"admin"};
    assert.equal((await create({question:"사진 등록",keywords:"",answer:"공개 안내"})).status,400);
    assert.equal((await create({question:"사진 등록",keywords:"사진,올리",answer:"사진 공개 안내"})).status,200);
    assert.equal(actions[0][1],"support_answer_created");
    const knowledgeId = db.prepare("SELECT id FROM support_knowledge").get().id;
    assert.equal((await admin.PATCH(request("/api/admin/support","PATCH",{id:knowledgeId,active:false}))).status,200);
    assert.equal(support.findSupportAnswer(db,"사진을 올리는 방법은요?"),null);
    assert.equal((await admin.PATCH(request("/api/admin/support","PATCH",{id:knowledgeId,active:true}))).status,200);
    let response = await ask("사진을 올리는 방법은요?");
    assert.deepEqual(await response.json(),{answer:"사진 공개 안내",source:"script"});
    response = await ask("이용 요금이 궁금해요");
    const price = await response.json();
    assert.match(price.answer,/49,000원/);
    assert.match(price.answer,/132,300원.*235,200원/);
    response = await ask("파트너 커미션은 얼마인가요?");
    assert.equal(response.status,200);
    assert.equal((await response.json()).source,"script");
    for (let i=0;i<10;i++) {
      const continued = await (await ask("이용 요금이 궁금해요")).json();
      assert.equal(continued.source,"script");
    }
    response = await ask("상대에게 폭력을 당했어요");
    assert.equal(response.status,200);
    assert.match((await response.json()).answer,/112/);
    const privateSupport = await (await ask("결제 환불을 요청합니다")).json();
    assert.equal(privateSupport.source,"human");
    assert.equal(privateSupport.handoff,undefined);
    identity = {...identity,paid:true};
    assert.equal((await (await ask("파트너 커미션은 얼마인가요?")).json()).source,"script");
    const agent = await (await ask("상담사 연결")).json();
    assert.equal(agent.source,"script");
    assert.equal(agent.handoff,"community");
    assert.equal((await (await ask("안녕하세요")).json()).handoff,undefined);
    for (const [question,expected] of [
      ["서비스에 대해 설명해줘",/결혼 매칭 서비스/],
      ["뭘 알아",/가입.*프로필.*멤버십/],
      ["얼마야",/49,000원.*132,300원.*235,200원/],
      ["여기가 뭐야?",/결혼 매칭 서비스/],
      ["멤버십 비용이 얼마예요?",/49,000원/],
      ["프로필 어떻게 써?",/프로필 페이지/],
      ["아직 답장이 없어요",/기다리는 시간/],
      ["아직 답장이 없어",/기다리는 시간/],
      ["인연을 만날 수 있을까요",/인연/],
      ["못생겼는데",/외모/],
    ]) {
      const answer = await (await ask(question)).json();
      assert.equal(answer.source,"script");
      assert.match(answer.answer,expected);
    }
    assert.equal(support.supportDay(new Date("2026-01-01T14:59:00Z")),"2026-01-01");
    assert.equal(support.supportDay(new Date("2026-01-01T15:00:00Z")),"2026-01-02");

    identity = {subject:"visitor:two",paid:false,token:"fixture",newToken:false};
    const clarification = await (await ask("그 외 일반적인 질문")).json();
    assert.equal(clarification.source,"human");
    assert.equal(clarification.warning,undefined);
    assert.equal(clarification.handoff,"community");
    values.SUPPORT_AI_ENABLED = "true";
    values.OPENROUTER_API_KEY = "";
    console.error = ()=>{};
    const unavailable = await ask("알 수 없는 다른 질문");
    assert.equal(unavailable.status,200);
    const unavailableResult = await unavailable.json();
    assert.equal(unavailableResult.handoff,"community");
    assert.equal(unavailableResult.warning,undefined);
    assert.ok(unavailableResult.answer);
    assert.equal(db.prepare("SELECT count FROM support_usage WHERE subject = ?").get(identity.subject),undefined);
    values.OPENROUTER_API_KEY = "fixture-key";
    console.error = oldError;
    let calls = 0;
    let sent;
    globalThis.fetch = async (url,options)=>{
      calls++;
      assert.equal(url,"https://openrouter.ai/api/v1/chat/completions");
      sent = JSON.parse(options.body);
      return Response.json({choices:[{message:{content:"일반적인 멤버십 안내입니다."}}]});
    };
    values.SUPPORT_AI_DAILY_LIMIT = "0";
    const disabledByLimit = await (await ask("등록되지 않은 질문")).json();
    assert.equal(disabledByLimit.handoff,"community");
    assert.equal(disabledByLimit.warning,undefined);
    assert.equal(calls,0);
    assert.equal((await (await ask("이용 요금이 궁금해요")).json()).source,"script");
    values.SUPPORT_AI_DAILY_LIMIT = "1";
    response = await ask("멤버십에 대해 PRIVATE-SECRET-QUESTION 궁금해요");
    assert.deepEqual(await response.json(),{answer:"일반적인 멤버십 안내입니다.",source:"ai"});
    assert.equal(calls,1);
    assert.equal(db.prepare("SELECT count FROM support_ai_usage WHERE day = ?").get(support.supportDay()).count,1);
    assert.equal(JSON.stringify(sent).includes("PRIVATE-SECRET-QUESTION"),false);
    assert.equal(JSON.stringify(sent).includes("사진 공개 안내"),false);
    assert.equal(sent.messages[1].content.includes("멤버십과 결제"),true);
    assert.match(sent.messages[0].content,/나결/);
    assert.match(sent.messages[0].content,/질문 원문이나 이전 대화는 받지 못/);
    assert.equal(sent.max_tokens,300);
    assert.equal(sent.provider.data_collection,"deny");
    identity = {...identity,paid:true};
    assert.equal((await (await ask("안녕하세요")).json()).source,"script");
    for (const [question,expected] of [
      ["결정사는 어떻게 고르나요",/비용과 계약 조건/],
      ["관심 메시지 예시",/인상 깊었어요/],
      ["첫 데이트가 긴장돼요",/긴장/],
      ["서운한 걸 어떻게 말하나요",/감정/],
      ["자녀 계획이 달라요",/현재 생각/],
      ["신분증을 보내줘도 되나요",/보내지 마세요/],
      ["헤어진 뒤 너무 힘들어요",/혼자 견디지/],
    ]) {
      const answer = await (await ask(question)).json();
      assert.equal(answer.source,"script");
      assert.match(answer.answer,expected);
    }
    assert.equal(calls,1);
    identity = {subject:"visitor:three",paid:false,token:"fixture",newToken:false};
    const exhausted = await (await ask("알 수 없는 다른 질문")).json();
    assert.equal(exhausted.source,"human");
    assert.equal(exhausted.handoff,"community");
    assert.equal(exhausted.warning,undefined);
    assert.equal(db.prepare("SELECT count FROM support_usage WHERE subject = ?").get(identity.subject),undefined);
    assert.equal(calls,1);
    assert.equal((await (await ask("이용 요금이 궁금해요")).json()).source,"script");
    await assert.rejects(support.requestSupportAI("private user text"),/Invalid support topic/);
    assert.equal((await feedback.POST(request("/api/support/feedback","POST",{question:"문의",answer:"답변",consent:false}))).status,400);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_feedback").get().count,0);
    assert.equal((await feedback.POST(request("/api/support/feedback","POST",{question:"문의",answer:"답변",consent:true}))).status,200);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_feedback").get().count,1);
    db.prepare("UPDATE support_feedback SET created_at = '2020-01-01T00:00:00.000Z'").run();
    support.purgeSupportData(db);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_feedback").get().count,0);
    values.SUPPORT_AI_DAILY_LIMIT = "2";
    identity = {subject:"visitor:failure",paid:false,token:"fixture",newToken:false};
    globalThis.fetch = async()=>new Response(null,{status:503});
    console.error = ()=>{};
    response = await ask("알 수 없는 AI 질문");
    assert.equal(response.status,200);
    const failed = await response.json();
    assert.equal(failed.handoff,"community");
    assert.equal(failed.warning,undefined);
    assert.ok(failed.answer);
    assert.equal(db.prepare("SELECT count FROM support_usage WHERE subject = ?").get(identity.subject),undefined);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
  } finally {
    globalThis.matchmakerDatabase = oldDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = oldVersion;
    globalThis.fetch = oldFetch;
    console.error = oldError;
    db.close();
  }
});

test("나결의 검토된 답변은 다양한 상담을 다루고 애매한 질문은 추측하지 않는다", () => {
  const plans = load("../src/lib/payment-plans.ts");
  const scripts = load("../src/lib/support-scripts.ts",{"./payment-plans":plans});
  const support = load("../src/lib/support.ts",{"./payment-plans":plans,"./support-scripts":scripts,"./runtime-settings":{getRuntimeSetting:()=>""}});
  const database = {prepare:()=>({all:()=>[]})};
  const variants = new Map();
  for (const entry of scripts.supportScripts()) {
    assert.ok(entry.questions.some(question=>!support.needsHumanSupport(question)&&!support.immediateSafetyAnswer(question)));
    for (const question of entry.questions) {
      const normalized = question.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[\s\p{P}\p{S}]+/gu,"");
      assert.ok(!variants.has(normalized)||variants.get(normalized)===entry.answer,`Conflicting script: ${question}`);
      variants.set(normalized,entry.answer);
    }
  }
  for (const [question,expected] of [
    ["안녕하세요!",/나결/],
    ["사진은 몇 장 올릴 수 있나요?",/3장/],
    ["멤버십 가격이 얼마인가요?",/49,000원/],
    ["첫 만남 장소 추천",/카페/],
    ["거절당해서 속상해요",/속상/],
    ["파트너 커미션은 얼마인가요?",/10%/],
  ]) assert.match(support.findSupportAnswer(database,question),expected);
  for (const question of ["멤버십 가격과 환불 정책이 궁금해요","사진은 어떻게 올려요 그리고 가격은요","가격이 비싼 이유가 궁금해요","서비스에 대해 설명해줘 그리고 얼마야"]) {
    assert.equal(support.findSupportAnswer(database,question),null);
  }
  assert.equal(support.immediateSafetyAnswer("상대와 마음이 잘 맞았어요"),null);
  assert.match(support.immediateSafetyAnswer("상대가 때렸어요"),/112/);
  assert.equal(support.needsHumanSupport("약속을 취소하고 싶어요"),false);
  assert.equal(support.needsHumanSupport("멤버십을 취소하고 싶어요"),true);
  assert.equal(support.needsHumanSupport("취소해 주세요"),true);
  assert.equal(support.needsHumanSupport("취소할 수 있나요?"),true);
  assert.equal(support.supportTopic("만남이 너무 불안해요"),"연애나 만남에 대한 불안");
  assert.equal(support.supportTopic("결혼을 준비하는 마음이 걱정돼요"),"연애나 만남에 대한 불안");
  assert.equal(support.supportTopic("상대와 무슨 이야기를 나눌까요"),"매칭과 대화");
  assert.equal(support.supportTopic("안전한 만남을 위한 조언"),"안전한 만남");
  assert.equal(support.supportTopic("오늘 날씨는 어떤가요"),"기타 또는 주제 불명");
  assert.equal(support.supportTopic("요즘 너무 외로워요"),"일반적인 고민");
  assert.equal(support.supportConversationTopic("그럼 어떻게 해야 하나요?",["만남이 너무 불안해요"]),"연애나 만남에 대한 불안");
  assert.equal(support.supportConversationTopic("그럼 더 알려주세요",["어떻게 해야 하나요?","만남이 너무 불안해요"]),"연애나 만남에 대한 불안");
  assert.equal(support.supportConversationTopic("그럼 오늘 날씨는 어떤가요?",["만남이 너무 불안해요"]),"기타 또는 주제 불명");
  assert.equal(support.supportConversationTopic("어떻게 해야 하나요?",["오늘 날씨는 어떤가요","만남이 너무 불안해요"]),"기타 또는 주제 불명");
  assert.equal(support.supportConversationTopic("어떻게 해야 하나요?"),"기타 또는 주제 불명");
  assert.match(support.supportFallbackAnswer("그럼 어떻게 해야 하나요?",[],["만남이 너무 불안해요"]),/인연/);
  assert.doesNotMatch(support.supportFallbackAnswer("오늘 날씨는 어떤가요",[],[]),/멤버십|프로필/);
  const reviewed = {prepare:()=>({all:()=>[{question:"관리자 답변",keywords:"첫,만남",answer:"운영팀의 검토 답변"}]})};
  assert.equal(support.findSupportAnswer(reviewed,"첫 만남 장소 추천"),"운영팀의 검토 답변");
});

test("상담은 공감하며 반복을 피하고 필요할 때 커뮤니티를 안내한다", async () => {
  const db = new DatabaseSync(":memory:");
  const oldDatabase = globalThis.matchmakerDatabase;
  const oldVersion = globalThis.matchmakerDatabaseSchemaVersion;
  const oldFetch = globalThis.fetch;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    const plans = load("../src/lib/payment-plans.ts");
    const values = {SUPPORT_ENABLED:"true",SUPPORT_AI_ENABLED:"false",SUPPORT_FREE_DAILY_LIMIT:"20",SUPPORT_AI_DAILY_LIMIT:"20",OPENROUTER_API_KEY:"fixture-key",OPENROUTER_MODEL:"fixture/model"};
    const settings = {getRuntimeSetting:key=>values[key]??""};
    const scripts = load("../src/lib/support-scripts.ts",{"./payment-plans":plans});
    const support = load("../src/lib/support.ts",{"./payment-plans":plans,"./support-scripts":scripts,"./runtime-settings":settings});
    const conversations = load("../src/lib/support-conversations.ts",{"./support":support});
    const identity = {subject:"visitor:one",paid:false,token:"device-one",newToken:false};
    const imports = {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":load("../src/lib/mutation-request.ts"),
      "../../../../lib/runtime-settings":settings, "../../../../lib/support":support,
      "../../../../lib/support-identity":{getSupportIdentity:async()=>identity,setSupportCookie:()=>{},supportConversationOwner:value=>value.token},
      "../../../../lib/support-conversations":conversations,
    };
    const chat = load("../src/app/api/support/chat/route.ts",imports);
    const conversation = load("../src/app/api/support/conversation/route.ts",imports);
    const id = "e9c61f40-8b95-423e-b719-889abc123456";
    const ask = async text=>(await chat.POST(request("/api/support/chat","POST",{message:text,consent:true,consentVersion:2,conversationId:id}))).json();
    assert.equal((await conversation.POST(request("/api/support/conversation","POST",{action:"consent",consentVersion:2}))).status,200);
    const first = await ask("인연을 만날 수 있을까요");
    const second = await ask("못생겼는데");
    assert.match(first.answer,/인연/);
    assert.match(second.answer,/외모/);
    assert.notEqual(first.answer,second.answer);
    assert.equal(second.warning,undefined);
    const unknown = [];
    for (const question of ["처음 보는 질문 하나","처음 보는 질문 둘","처음 보는 질문 셋","처음 보는 질문 넷"]) {
      const result = await ask(question);
      assert.equal(result.warning,undefined);
      assert.equal(result.handoff,"community");
      assert.ok(result.answer);
      unknown.push(result.answer);
    }
    assert.equal(new Set(unknown).size,unknown.length);
    assert.deepEqual(conversations.recentSupportTurns(db,"other-device",id),[]);
    values.SUPPORT_AI_ENABLED = "true";
    let calls = 0;
    const sent = [];
    globalThis.fetch = async (_url,options)=>{
      calls++;
      assert.equal(options.body.includes("PRIVATE-QUESTION"),false);
      sent.push(JSON.parse(options.body));
      return Response.json({choices:[{message:{content:"일반적인 안내입니다."}}]});
    };
    const ai = await ask("PRIVATE-QUESTION 1");
    const repeated = await ask("PRIVATE-QUESTION 2");
    assert.equal(ai.source,"ai");
    assert.equal(repeated.source,"human");
    assert.notEqual(repeated.answer,ai.answer);
    assert.equal(repeated.warning,undefined);
    assert.equal(repeated.handoff,"community");
    assert.equal(calls,2);
    const known = await ask("안녕하세요");
    const repeatedKnown = await ask("안녕하세요");
    assert.equal(known.source,"script");
    assert.notEqual(repeatedKnown.answer,known.answer);
    assert.equal(calls,3);
    await ask("소개팅이 걱정돼요 PRIVATE-CONTEXT");
    await ask("그럼 어떻게 해야 하나요?");
    await ask("오늘 날씨 알려줘요 PRIVATE-WEATHER");
    assert.match(sent[3].messages[1].content,/연애나 만남에 대한 불안/);
    assert.match(sent[4].messages[1].content,/연애나 만남에 대한 불안/);
    assert.match(sent[5].messages[1].content,/기타 또는 주제 불명/);
    assert.match(sent[5].messages[0].content,/치료사 역할을 하거나 진단·치료하지 말고/);
    assert.match(sent[5].messages[0].content,/요청하지 않은 서비스 홍보/);
    assert.doesNotMatch(JSON.stringify(sent.slice(3)),/PRIVATE-CONTEXT|PRIVATE-WEATHER|그럼 어떻게 해야 하나요/);
    await ask("약속을 취소하고 싶어요");
    assert.equal(calls,7);
    assert.match((await ask("상대가 때렸어요")).answer,/112/);
    assert.equal((await ask("환불 문의")).source,"human");
    assert.equal(calls,7);
  } finally {
    globalThis.matchmakerDatabase = oldDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = oldVersion;
    globalThis.fetch = oldFetch;
    db.close();
  }
});

test("appearance concerns receive compassionate replies and AI receives only a safe topic", async () => {
  const db = new DatabaseSync(":memory:");
  const oldDatabase = globalThis.matchmakerDatabase;
  const oldVersion = globalThis.matchmakerDatabaseSchemaVersion;
  const oldFetch = globalThis.fetch;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    const plans = load("../src/lib/payment-plans.ts");
    const values = {SUPPORT_ENABLED:"true", SUPPORT_AI_ENABLED:"false", SUPPORT_FREE_DAILY_LIMIT:"20", SUPPORT_AI_DAILY_LIMIT:"20", OPENROUTER_API_KEY:"fixture-key", OPENROUTER_MODEL:"fixture/model"};
    const settings = {getRuntimeSetting:key=>values[key]??""};
    const scripts = load("../src/lib/support-scripts.ts",{"./payment-plans":plans});
    const support = load("../src/lib/support.ts",{"./payment-plans":plans,"./support-scripts":scripts,"./runtime-settings":settings});
    const conversations = load("../src/lib/support-conversations.ts",{"./support":support});
    const identity = {subject:"visitor:appearance",paid:true,token:"appearance-device",newToken:false};
    const imports = {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":load("../src/lib/mutation-request.ts"),
      "../../../../lib/runtime-settings":settings, "../../../../lib/support":support,
      "../../../../lib/support-identity":{getSupportIdentity:async()=>identity,setSupportCookie:()=>{},supportConversationOwner:value=>value.token},
      "../../../../lib/support-conversations":conversations,
    };
    const chat = load("../src/app/api/support/chat/route.ts",imports);
    const conversation = load("../src/app/api/support/conversation/route.ts",imports);
    assert.equal((await conversation.POST(request("/api/support/conversation","POST",{action:"consent",consentVersion:2}))).status,200);
    db.prepare("INSERT INTO support_knowledge (id,question,keywords,answer,active,created_at) VALUES (?,?,?,?,1,?)")
      .run("photo-generic","사진 등록","사진,올리","사진 등록 안내","2026-01-01");
    let calls = 0;
    let sent;
    globalThis.fetch = async (_url,options)=>{
      calls++;
      sent = JSON.parse(options.body);
      return Response.json({choices:[{message:{content:"마음이 불안하실 수 있어요. 어떤 점이 가장 걱정되시나요?"}}]});
    };
    for (const [enabled,id] of [["false","e9c61f40-8b95-423e-b719-889abc123456"],["true","e9c61f40-8b95-423e-b719-889abc123457"]]) {
      values.SUPPORT_AI_ENABLED = enabled;
      const ask = async message=>(await chat.POST(request("/api/support/chat","POST",{message,consent:true,consentVersion:2,conversationId:id}))).json();
      const first = await ask("나 못생겼는데 결혼할 수 있을까요?");
      const followUp = await ask("외모에 자신없는데 사진 올리기가 망설여져서요");
      const variation = await (await chat.POST(request("/api/support/chat","POST",{message:"사진을 올리는 게 두려워서 고민이에요",consent:true}))).json();
      assert.equal(first.source,"script");
      assert.match(first.answer,/걱정.*마음/);
      assert.match(first.answer,/외모 하나로/);
      assert.equal(followUp.source,"script");
      assert.match(followUp.answer,/사진.*마음에 걸리/);
      assert.match(followUp.answer,/서두르지/);
      assert.doesNotMatch(followUp.answer,/멤버십|유료/);
      assert.equal(variation.source,"script");
      assert.match(variation.answer,/사진/);
      assert.equal(first.handoff,undefined);
      assert.equal(followUp.handoff,undefined);
    }
    assert.equal(calls,0);
    const ai = await (await chat.POST(request("/api/support/chat","POST",{message:"소개팅이 걱정돼요 PRIVATE-QUESTION",consent:true}))).json();
    assert.equal(ai.source,"ai");
    assert.equal(ai.handoff,undefined);
    assert.equal(calls,1);
    assert.match(sent.messages[1].content,/연애나 만남에 대한 불안/);
    assert.doesNotMatch(JSON.stringify(sent),/PRIVATE-QUESTION|소개팅이 걱정돼요/);
    assert.match(sent.messages[0].content,/요청하지 않은 서비스 홍보/);
    assert.equal(support.findSupportAnswer(db,"상대가 못생겼는데 어떻게 해요"),null);
    db.prepare("INSERT INTO support_knowledge (id,question,keywords,answer,active,created_at) VALUES (?,?,?,?,1,?)")
      .run("photo-specific","사진을 올리는 게 두려워서 고민이에요","","직접 검토한 답변","2026-01-02");
    assert.equal(support.findSupportAnswer(db,"사진을 올리는 게 두려워서 고민이에요"),"직접 검토한 답변");
  } finally {
    globalThis.matchmakerDatabase = oldDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = oldVersion;
    globalThis.fetch = oldFetch;
    db.close();
  }
});

test("새 동의로 저장된 상담은 별점과 주간 지표에 반영되고 철회하면 삭제된다", async () => {
  const db = new DatabaseSync(":memory:");
  const oldDatabase = globalThis.matchmakerDatabase;
  const oldVersion = globalThis.matchmakerDatabaseSchemaVersion;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    const plans = load("../src/lib/payment-plans.ts");
    const settings = {getRuntimeSetting:key=>({
      SUPPORT_ENABLED:"true", SUPPORT_AI_ENABLED:"false", SUPPORT_FREE_DAILY_LIMIT:"5", SUPPORT_AI_DAILY_LIMIT:"0",
    })[key]??""};
    const scripts = load("../src/lib/support-scripts.ts",{"./payment-plans":plans});
    const support = load("../src/lib/support.ts",{"./payment-plans":plans,"./support-scripts":scripts,"./runtime-settings":settings});
    const conversations = load("../src/lib/support-conversations.ts",{"./support":support});
    const mutation = load("../src/lib/mutation-request.ts");
    let identity = {subject:"visitor:one",paid:false,token:"device-one",newToken:false};
    const identityModule = {getSupportIdentity:async()=>identity,setSupportCookie:()=>{},supportConversationOwner:value=>value.token};
    const imports = {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":mutation,
      "../../../../lib/runtime-settings":settings, "../../../../lib/support":support,
      "../../../../lib/support-identity":identityModule, "../../../../lib/support-conversations":conversations,
    };
    const chat = load("../src/app/api/support/chat/route.ts",imports);
    const conversation = load("../src/app/api/support/conversation/route.ts",imports);
    const id = "e9c61f40-8b95-423e-b719-889abc123456";
    const message = text=>chat.POST(request("/api/support/chat","POST",{message:text,consent:true,consentVersion:2,conversationId:id}));
    const action = body=>conversation.POST(request("/api/support/conversation","POST",body));
    assert.equal((await message("안녕하세요")).status,403);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_turns").get().count,0);
    assert.equal((await action({action:"consent",consentVersion:1})).status,400);
    assert.equal((await action({action:"consent",consentVersion:2})).status,200);
    assert.equal((await message("안녕하세요")).status,200);
    assert.equal((await message("알 수 없는 개인적인 질문")).status,200);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_turns").get().count,2);
    for (const rating of [0,6,3.5,"4"]) {
      assert.equal((await action({action:"rate",consentVersion:2,id,rating})).status,400);
    }
    identity = {...identity,token:"different-device"};
    assert.equal((await action({action:"rate",consentVersion:2,id,rating:4})).status,409);
    identity = {...identity,token:"device-one"};
    assert.equal((await action({action:"rate",consentVersion:2,id,rating:4})).status,200);
    assert.equal((await action({action:"rate",consentVersion:2,id,rating:4})).status,200);
    assert.equal((await action({action:"rate",consentVersion:2,id,rating:5})).status,409);
    const now = new Date();
    const previousWeek = new Date(conversations.supportWeekStart(now).getTime()-7*24*60*60*1000+60*60*1000).toISOString();
    db.prepare("UPDATE support_conversations SET created_at=?").run(previousWeek);
    db.prepare("UPDATE support_turns SET created_at=?").run(previousWeek);
    const week = conversations.supportWeeklyReport(db,now)[1];
    assert.equal(week.conversations,1);
    assert.equal(week.turns,2);
    assert.equal(week.scripted,1);
    assert.equal(week.unresolved,1);
    assert.equal(week.rated,1);
    assert.equal(week.rating_sum,4);
    assert.equal(week.positive,1);
    assert.equal(conversations.supportWeekStart(new Date("2026-01-04T15:00:00Z")).toISOString(),"2026-01-04T15:00:00.000Z");
    assert.equal((await conversation.DELETE(request("/api/support/conversation","DELETE",{}))).status,200);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_turns").get().count,0);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_conversations").get().count,0);
    assert.equal((await message("안녕하세요")).status,403);
    assert.throws(()=>conversations.recordSupportTurn(db,"device-one",id,"질문","응답","script"),/consent is not active/);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_turns").get().count,0);
  } finally {
    globalThis.matchmakerDatabase = oldDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = oldVersion;
    db.close();
  }
});

test("support identity uses a persistent anonymous cookie", async () => {
  let currentUser = null;
  let token;
  const identity = load("../src/lib/support-identity.ts", {
    "next/headers":{cookies:async()=>({get:()=>token?{value:token}:undefined})},
    "./session":{getCurrentUser:async()=>currentUser},
  });
  const first = await identity.getSupportIdentity();
  assert.equal(first.newToken,true);
  assert.equal(first.token.length,43);
  const response = nextServer.NextResponse.json({ok:true});
  identity.setSupportCookie(response,first);
  assert.match(response.headers.get("set-cookie"),/HttpOnly/i);
  token = first.token;
  const again = await identity.getSupportIdentity();
  assert.equal(again.subject,first.subject);
  assert.equal(again.newToken,false);
  currentUser = {id:"paid"};
  const paid = await identity.getSupportIdentity();
  assert.equal(paid.subject,"user:paid");
  assert.equal(identity.supportConversationOwner(first),identity.supportConversationOwner(paid));
});

test("admin support settings validate limits and never return saved API keys", async () => {
  const db = new DatabaseSync(":memory:");
  const oldDatabase = globalThis.matchmakerDatabase;
  const oldVersion = globalThis.matchmakerDatabaseSchemaVersion;
  globalThis.matchmakerDatabase = db;
  globalThis.matchmakerDatabaseSchemaVersion = undefined;
  try {
    const database = load("../src/lib/database.ts");
    database.getDatabase();
    const settings = load("../src/lib/runtime-settings.ts",{"./database":database});
    const mutation = load("../src/lib/mutation-request.ts");
    const route = load("../src/app/api/admin/settings/route.ts",{
      "next/server":nextServer, "next/cache":{revalidatePath:()=>{}},
      "../../../../lib/database":database, "../../../../lib/runtime-settings":settings,
      "../../../../lib/mutation-request":mutation, "../../../../lib/session":{getCurrentUser:async()=>({id:"admin"})},
      "../../../../lib/admin":{isAdmin:()=>true,recordAdminAction:()=>{}},
    });
    const save = (values,clear=[])=>route.PUT(request("/api/admin/settings","PUT",{values,reset:[],clear}));
    for (const values of [
      {SUPPORT_AI_DAILY_LIMIT:"501"},
      {SUPPORT_AI_ENABLED:"yes"}, {OPENROUTER_MODEL:"not a model"},
      {SUPPORT_OPEN_CHAT_URL:"javascript:alert(1)"}, {SUPPORT_OPEN_CHAT_URL:"https://user:password@example.com/"},
    ]) assert.equal((await save(values)).status,400);
    assert.equal((await save({},["SUPPORT_AI_DAILY_LIMIT"])).status,400);
    assert.equal(settings.getAdminRuntimeSettings().some(setting=>setting.key==="SUPPORT_FREE_DAILY_LIMIT"),false);
    const response = await save({OPENROUTER_API_KEY:"fixture-private-key",SUPPORT_AI_ENABLED:"true",SUPPORT_AI_DAILY_LIMIT:"8"});
    assert.equal(response.status,200);
    const result = await response.text();
    assert.equal(result.includes("fixture-private-key"),false);
    assert.equal(settings.getRuntimeSetting("OPENROUTER_API_KEY"),"fixture-private-key");
    assert.equal(settings.getAdminRuntimeSettings().find(setting=>setting.key==="OPENROUTER_API_KEY").value,"");
    assert.equal(JSON.stringify(settings.getPublicRuntimeSettings()).includes("fixture-private-key"),false);
    assert.equal((await save({SUPPORT_OPEN_CHAT_URL:"https://open.kakao.com/o/example"})).status,200);
    assert.equal(settings.getRuntimeSetting("SUPPORT_OPEN_CHAT_URL"),"https://open.kakao.com/o/example");
    assert.equal(settings.safeHttpsUrl("https://open.kakao.com/o/example"),"https://open.kakao.com/o/example");
    assert.equal(settings.safeHttpsUrl("http://example.com"),null);
  } finally {
    globalThis.matchmakerDatabase = oldDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = oldVersion;
    db.close();
  }
});
