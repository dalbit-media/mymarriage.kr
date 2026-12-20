import "server-only";

import { getDatabase } from "./database";

type CountRow={count:number};
type Metric={label:string;value:number;note:string;href:string};

const database=()=>getDatabase();
const count=(sql:string,...params:string[])=>Number((database().prepare(sql).get(...params) as CountRow|undefined)?.count??0);
const since=(days:number)=>new Date(Date.now()-days*86400000).toISOString();

export function getAdminOverview(){
  const totalUsers=count("SELECT COUNT(*) count FROM users");
  const profiles=count("SELECT COUNT(*) count FROM profiles");
  const metrics:Metric[]=[
    {label:"전체 사용자",value:totalUsers,note:`프로필 전환 ${totalUsers?Math.round(profiles/totalUsers*100):0}%`,href:"/admin/users"},
    {label:"오늘 신규 가입",value:count("SELECT COUNT(*) count FROM users WHERE created_at >= date('now')"),note:`최근 7일 ${count("SELECT COUNT(*) count FROM users WHERE created_at >= ?",since(7))}명`,href:"/admin/growth"},
    {label:"일간 활성 사용자",value:count("SELECT COUNT(DISTINCT user_id) count FROM telemetry_events WHERE user_id IS NOT NULL AND created_at >= ?",since(1)),note:"최근 24시간 로그인 사용자",href:"/admin/activity"},
    {label:"완성 프로필",value:profiles,note:`전체 사용자 중 ${totalUsers?Math.round(profiles/totalUsers*100):0}%`,href:"/admin/users"},
    {label:"관심 표현",value:count("SELECT COUNT(*) count FROM interests"),note:`상호 매칭 ${count("SELECT COUNT(*) count FROM interests WHERE status='accepted'")}건`,href:"/admin/activity"},
    {label:"결제 시도",value:count("SELECT COUNT(*) count FROM telemetry_events WHERE event='payment_attempt'"),note:`최근 7일 ${count("SELECT COUNT(*) count FROM telemetry_events WHERE event='payment_attempt' AND created_at >= ?",since(7))}건`,href:"/admin/telemetry"},
    {label:"결제 완료액",value:count("SELECT COALESCE(SUM(amount),0) count FROM payments WHERE status='paid'"),note:`${count("SELECT COUNT(*) count FROM payments WHERE status='paid'")}건 승인`,href:"/admin/payments"},
    {label:"정산 대기 수수료",value:count("SELECT COALESCE(SUM(amount),0) count FROM partner_commissions WHERE status='pending' AND reversed_at IS NULL"),note:`파트너 ${count("SELECT COUNT(DISTINCT partner_user_id) count FROM partner_commissions WHERE status='pending' AND reversed_at IS NULL")}명`,href:"/admin/commissions"},
    {label:"파트너",value:count("SELECT COUNT(*) count FROM partners"),note:`추천 가입 ${count("SELECT COUNT(*) count FROM referrals")}명`,href:"/admin/partners"},
    {label:"광고 시작 시도",value:count("SELECT COUNT(*) count FROM telemetry_events WHERE event='ad_manager_signup_attempt'"),note:`최근 7일 ${count("SELECT COUNT(*) count FROM telemetry_events WHERE event='ad_manager_signup_attempt' AND created_at >= ?",since(7))}건`,href:"/admin/telemetry"},
    {label:"위험 신호",value:count("SELECT COUNT(*) count FROM (SELECT COALESCE(NULLIF(ip_hash,''),user_id) actor FROM telemetry_events WHERE created_at >= ? AND COALESCE(NULLIF(ip_hash,''),user_id) IS NOT NULL GROUP BY actor HAVING COUNT(*) >= 150)",since(1)),note:"24시간 이벤트 150회 이상",href:"/admin/risk"},
  ];
  const recentEvents=database().prepare("SELECT event,source,COUNT(*) count FROM telemetry_events WHERE created_at >= ? GROUP BY event,source ORDER BY count DESC LIMIT 8").all(since(7)) as Record<string,unknown>[];
  const daily=database().prepare("SELECT substr(created_at,1,10) day,COUNT(*) signups FROM users WHERE created_at >= ? GROUP BY day ORDER BY day").all(since(14)) as Record<string,unknown>[];
  return {metrics,recentEvents,daily};
}

export function getAdminSection(section:string){
  if(section==="users")return {title:"사용자와 프로필",description:"가입, 프로필 완성, 인증 제공자와 최근 가입 흐름",columns:["가입일","계정","제공자","프로필","받은 관심"],rows:database().prepare(`SELECT substr(users.created_at,1,10) joined,COALESCE(users.email,users.phone,'익명') account,users.auth_provider provider,CASE WHEN profiles.user_id IS NULL THEN '미완성' ELSE '완성' END profile,(SELECT COUNT(*) FROM interests WHERE recipient_user_id=users.id) interests FROM users LEFT JOIN profiles ON profiles.user_id=users.id ORDER BY users.created_at DESC LIMIT 100`).all() as Record<string,unknown>[]};
  if(section==="growth")return {title:"성장 추이",description:"최근 30일 가입과 프로필 제출 추세",columns:["날짜","신규 가입","프로필 제출"],rows:database().prepare(`WITH RECURSIVE dates(day) AS (SELECT date('now','-29 day') UNION ALL SELECT date(day,'+1 day') FROM dates WHERE day<date('now')) SELECT dates.day,COUNT(DISTINCT users.id) signups,COUNT(DISTINCT profiles.user_id) profiles FROM dates LEFT JOIN users ON substr(users.created_at,1,10)=dates.day LEFT JOIN profiles ON substr(profiles.updated_at,1,10)=dates.day GROUP BY dates.day ORDER BY dates.day DESC`).all() as Record<string,unknown>[]};
  if(section==="activity")return {title:"활동과 참여",description:"페이지 조회, 관심 표현, 댓글과 현재 활성 흐름",columns:["지표","값","기간"],rows:[{metric:"페이지 조회",value:count("SELECT COALESCE(SUM(views),0) count FROM page_daily_views WHERE day >= date('now','-7 day')"),period:"최근 7일"},{metric:"활성 사용자",value:count("SELECT COUNT(DISTINCT user_id) count FROM telemetry_events WHERE user_id IS NOT NULL AND created_at >= ?",since(1)),period:"최근 24시간"},{metric:"현재 방문자",value:count("SELECT COUNT(DISTINCT visitor_id) count FROM page_presence WHERE last_seen >= ?",new Date(Date.now()-120000).toISOString()),period:"최근 2분"},{metric:"관심 표현",value:count("SELECT COUNT(*) count FROM interests WHERE created_at >= ?",since(7)),period:"최근 7일"},{metric:"댓글",value:count("SELECT COUNT(*) count FROM story_comments WHERE created_at >= ?",since(7)),period:"최근 7일"},{metric:"댓글 좋아요",value:count("SELECT COUNT(*) count FROM story_comment_likes WHERE created_at >= ?",since(7)),period:"최근 7일"}]};
  if(section==="telemetry")return {title:"텔레메트리와 퍼널",description:"핵심 전환 이벤트, 클릭, 경로별 효용과 결제·광고 시도",columns:["이벤트","소스","횟수","사용자","최근 발생"],rows:database().prepare(`SELECT event,source,COUNT(*) count,COUNT(DISTINCT user_id) users,MAX(created_at) latest FROM telemetry_events GROUP BY event,source ORDER BY count DESC LIMIT 100`).all() as Record<string,unknown>[],paths:database().prepare(`SELECT COALESCE(json_extract(metadata,'$.path'),'알 수 없음') path,COUNT(*) count,COUNT(DISTINCT user_id) users FROM telemetry_events WHERE event IN ('page_view','ui_click') GROUP BY path ORDER BY count DESC LIMIT 30`).all() as Record<string,unknown>[]};
  if(section==="risk")return {title:"위험과 의심 행동",description:"공유 네트워크, 비정상 이벤트 빈도와 자동화 가능성 신호",columns:["행위자 지문","이벤트","연결 사용자","최근 발생","판정"],rows:database().prepare(`SELECT substr(COALESCE(NULLIF(ip_hash,''),user_id),1,12) actor,COUNT(*) events,COUNT(DISTINCT user_id) users,MAX(created_at) latest,CASE WHEN COUNT(*)>=300 THEN '높음' WHEN COUNT(*)>=150 OR COUNT(DISTINCT user_id)>=4 THEN '주의' ELSE '관찰' END risk FROM telemetry_events WHERE created_at >= ? AND COALESCE(NULLIF(ip_hash,''),user_id) IS NOT NULL GROUP BY COALESCE(NULLIF(ip_hash,''),user_id) HAVING COUNT(*)>=50 OR COUNT(DISTINCT user_id)>=3 ORDER BY events DESC LIMIT 100`).all(since(1)) as Record<string,unknown>[]};
  return null;
}
