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

test("reviewed answers, daily limits, safe AI fallback, and consented feedback", async () => {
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
    const mutation = load("../src/lib/mutation-request.ts");
    let identity = {subject:"visitor:one",paid:false,token:"fixture",newToken:false};
    let identityChecks = 0;
    const identityModule = {getSupportIdentity:async()=>{identityChecks++;return identity;},setSupportCookie:()=>{}};
    const chat = load("../src/app/api/support/chat/route.ts", {
      "next/server":nextServer, "../../../../lib/database":database, "../../../../lib/mutation-request":mutation,
      "../../../../lib/runtime-settings":settings, "../../../../lib/support":support, "../../../../lib/support-identity":identityModule,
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
    assert.equal(identityChecks,0);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM support_usage").get().count,0);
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
    assert.match(price.answer,/129,000원/);
    assert.equal((await ask("파트너 커미션은 얼마인가요?")).status,429);
    assert.equal((await (await ask("결제 환불을 요청합니다")).json()).source,"human");
    identity = {...identity,paid:true};
    assert.equal((await (await ask("파트너 커미션은 얼마인가요?")).json()).source,"script");
    assert.equal(support.supportDay(new Date("2026-01-01T14:59:00Z")),"2026-01-01");
    assert.equal(support.supportDay(new Date("2026-01-01T15:00:00Z")),"2026-01-02");

    identity = {subject:"visitor:two",paid:false,token:"fixture",newToken:false};
    assert.equal((await (await ask("그 외 일반적인 질문")).json()).source,"human");
    values.SUPPORT_AI_ENABLED = "true";
    let calls = 0;
    let sent;
    globalThis.fetch = async (url,options)=>{
      calls++;
      assert.equal(url,"https://openrouter.ai/api/v1/chat/completions");
      sent = JSON.parse(options.body);
      return Response.json({choices:[{message:{content:"일반적인 멤버십 안내입니다."}}]});
    };
    response = await ask("멤버십에 대해 PRIVATE-SECRET-QUESTION 궁금해요");
    assert.deepEqual(await response.json(),{answer:"일반적인 멤버십 안내입니다.",source:"ai"});
    assert.equal(calls,1);
    assert.equal(JSON.stringify(sent).includes("PRIVATE-SECRET-QUESTION"),false);
    assert.equal(JSON.stringify(sent).includes("사진 공개 안내"),false);
    assert.equal(sent.messages[1].content.includes("멤버십과 결제"),true);
    assert.match(sent.messages[0].content,/나결/);
    assert.match(sent.messages[0].content,/질문 원문이나 이전 대화는 받지 못/);
    assert.equal(sent.max_tokens,300);
    assert.equal(sent.provider.data_collection,"deny");
    identity = {...identity,paid:true};
    assert.equal((await (await ask("안녕하세요")).json()).source,"script");
    assert.equal(calls,1);
    identity = {subject:"visitor:three",paid:false,token:"fixture",newToken:false};
    assert.equal((await (await ask("알 수 없는 다른 질문")).json()).source,"human");
    assert.equal(calls,1);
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
    assert.equal((await ask("알 수 없는 AI 질문")).status,503);
    assert.equal(db.prepare("SELECT count FROM support_usage WHERE subject = ?").get(identity.subject).count,0);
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
  for (const [question,expected] of [
    ["안녕하세요!",/나결/],
    ["사진은 몇 장 올릴 수 있나요?",/3장/],
    ["멤버십 가격이 얼마인가요?",/49,000원/],
    ["첫 만남 장소 추천",/카페/],
    ["거절당해서 속상해요",/속상/],
    ["파트너 커미션은 얼마인가요?",/10%/],
  ]) assert.match(support.findSupportAnswer(database,question),expected);
  for (const question of ["멤버십 가격과 환불 정책이 궁금해요","사진은 어떻게 올려요 그리고 가격은요","가격이 비싼 이유가 궁금해요"]) {
    assert.equal(support.findSupportAnswer(database,question),null);
  }
  assert.equal(support.supportTopic("만남이 너무 불안해요"),"매칭과 대화");
  assert.equal(support.supportTopic("결혼을 준비하는 마음이 걱정돼요"),"결혼 고민");
  assert.equal(support.supportTopic("상대와 무슨 이야기를 나눌까요"),"매칭과 대화");
  assert.equal(support.supportTopic("안전한 만남을 위한 조언"),"안전한 만남");
  const reviewed = {prepare:()=>({all:()=>[{question:"관리자 답변",keywords:"첫,만남",answer:"운영팀의 검토 답변"}]})};
  assert.equal(support.findSupportAnswer(reviewed,"첫 만남 장소 추천"),"운영팀의 검토 답변");
});

test("support identity uses a persistent anonymous cookie and paid membership", async () => {
  let currentUser = null;
  let token;
  const identity = load("../src/lib/support-identity.ts", {
    "next/headers":{cookies:async()=>({get:()=>token?{value:token}:undefined})},
    "./session":{getCurrentUser:async()=>currentUser},
    "./membership":{getMembershipStatus:id=>({active:id==="paid"})},
  });
  const first = await identity.getSupportIdentity();
  assert.equal(first.paid,false);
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
  assert.equal(paid.paid,true);
  assert.equal(paid.subject,"user:paid");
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
      {SUPPORT_FREE_DAILY_LIMIT:"0"}, {SUPPORT_AI_DAILY_LIMIT:"501"},
      {SUPPORT_AI_ENABLED:"yes"}, {OPENROUTER_MODEL:"not a model"},
    ]) assert.equal((await save(values)).status,400);
    assert.equal((await save({},["SUPPORT_FREE_DAILY_LIMIT"])).status,400);
    const response = await save({OPENROUTER_API_KEY:"fixture-private-key",SUPPORT_AI_ENABLED:"true",SUPPORT_FREE_DAILY_LIMIT:"8"});
    assert.equal(response.status,200);
    const result = await response.text();
    assert.equal(result.includes("fixture-private-key"),false);
    assert.equal(settings.getRuntimeSetting("OPENROUTER_API_KEY"),"fixture-private-key");
    assert.equal(settings.getAdminRuntimeSettings().find(setting=>setting.key==="OPENROUTER_API_KEY").value,"");
    assert.equal(JSON.stringify(settings.getPublicRuntimeSettings()).includes("fixture-private-key"),false);
  } finally {
    globalThis.matchmakerDatabase = oldDatabase;
    globalThis.matchmakerDatabaseSchemaVersion = oldVersion;
    db.close();
  }
});
