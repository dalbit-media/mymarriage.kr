import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getRuntimeSetting } from "../../../lib/runtime-settings";
import { getCurrentUser } from "../../../lib/session";

const plans={"1month":{price:49000},"3months":{price:129000}} as const;
const paymentSources=new Set(["profile_card","catalog_cta"]);
const allowedEvents=new Set(["page_view","ui_click","profile_submit","signup_completed","payment_attempt","ad_manager_signup_attempt","ad_published"]);

type TelemetryBody={event?:unknown;source?:unknown;plan?:unknown;label?:unknown;path?:unknown;metadata?:unknown};

export async function POST(request:Request){
  const body=await request.json().catch(()=>null) as TelemetryBody|null;
  if(!body||typeof body.event!=="string"||!allowedEvents.has(body.event))return NextResponse.json({accepted:false},{status:400});
  const source=typeof body.source==="string"?body.source.slice(0,100):"";
  if(body.event==="payment_attempt"&&(typeof body.plan!=="string"||!(body.plan in plans)||!paymentSources.has(source)))return NextResponse.json({accepted:false},{status:400});
  const metadata={
    ...(typeof body.metadata==="object"&&body.metadata&&!Array.isArray(body.metadata)?body.metadata:{}),
    ...(typeof body.label==="string"?{label:body.label.slice(0,120)}:{}),
    ...(typeof body.path==="string"?{path:body.path.slice(0,240)}:{}),
    ...(body.event==="payment_attempt"&&typeof body.plan==="string"?{plan:body.plan,...plans[body.plan as keyof typeof plans]}:{}),
  };
  const serialized=JSON.stringify(metadata).slice(0,4000);
  const forwarded=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"";
  const ipHash=forwarded?createHash("sha256").update(`${getRuntimeSetting("TELEMETRY_HASH_SALT")||"local"}:${forwarded}`).digest("hex"):"";
  const user=await getCurrentUser();
  getDatabase().prepare("INSERT INTO telemetry_events (id,user_id,event,source,metadata,ip_hash,user_agent,created_at) VALUES (?,?,?,?,?,?,?,?)").run(randomUUID(),user?.id??null,body.event,source,serialized,ipHash,(request.headers.get("user-agent")??"").slice(0,300),new Date().toISOString());
  return NextResponse.json({accepted:true},{status:202});
}