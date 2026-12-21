"use client";

import { ArrowRight, LockKeyhole, Mail, Phone } from "lucide-react";
import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { safeReturnPath } from "../../lib/return-path";
import { announceSessionChange } from "../session-change";
import BrandLogo from "../brand-logo";
import profileData from "../profile/profile-data.json";
import profileStyles from "../profile/profile.module.css";
import styles from "./signup.module.css";

const signupSteps=profileData.stepNames.map((name,index)=>({id:index+1,name})).filter(step=>step.id!==6).map(step=>step.name).concat("회원가입");
const providers = [
  { id: "kakao", label: "카카오로 계속하기", mark: "K", className: styles.kakao },
  { id: "naver", label: "네이버로 계속하기", mark: "N", className: styles.naver },
  { id: "google", label: "Google로 계속하기", mark: "G", className: styles.google },
  { id: "apple", label: "Apple로 계속하기", mark: "●", className: styles.apple },
];

type SignupFlow="profileReview"|"partner"|"advertiser"|"membership"|"messages"|"admin"|"member";
const flowCopy:Record<SignupFlow,{label:string;eyebrow:string;title:string;description:string;steps:string[];panel:string}> = {
  profileReview:{
    label:"프로필 연결",eyebrow:"FINAL STEP · ACCOUNT",title:"작성한 프로필,\n계정에 연결해요.",
    description:"이 브라우저에 작성한 내용이 남아 있다면 계정 확인 후 내 프로필에서 연결할 수 있어요. 이미 프로필이 있는 계정은 기존 프로필이 유지됩니다.",
    steps:["이 브라우저에 작성한 프로필 보관","가입하거나 기존 계정으로 로그인","내 프로필에서 연결 상태 확인"],
    panel:"가입 또는 로그인 후 내 프로필에서 작성 내용을 확인해 주세요.",
  },
  partner:{
    label:"파트너 가입",eyebrow:"PARTNER PROGRAM",title:"링크 공유로 시작하는\n평생 커미션.",
    description:"무료로 파트너에 등록하고 내 소개 링크를 공유하세요. 소개 고객의 실제 유료 결제마다 최소 10% 커미션이 적립됩니다. 성과에 따른 추가 커미션은 승인 후 적용됩니다.",
    steps:["가입하거나 기존 계정으로 로그인","무료 파트너 등록 후 내 링크 확인","링크를 공유하고 파트너 센터에서 성과 확인"],
    panel:"가입 또는 로그인 후 파트너로 등록되고 파트너 센터로 이동합니다.",
  },
  advertiser:{
    label:"광고주 가입",eyebrow:"ONLINE FAIR ADS",title:"우리 브랜드를\n박람회에서 소개해요.",
    description:"계정을 확인한 뒤 광고 관리 시작하기를 눌러 광고주 권한을 등록하세요. 광고와 잔액은 현재 이 브라우저에만 저장되는 데모입니다.",
    steps:["가입하거나 기존 계정으로 로그인","광고 시작 화면에서 광고주 권한 등록","광고 관리에서 소재와 입찰 데모 체험"],
    panel:"가입 또는 로그인 후 광고 시작 화면에서 권한을 등록할 수 있습니다.",
  },
  membership:{
    label:"멤버십 이용",eyebrow:"MEMBERSHIP",title:"좋은 인연을 만날\n준비를 이어가요.",
    description:"멤버십 결제에는 계정이 필요합니다. 계정을 확인한 뒤 돌아간 화면에서 멤버십과 프로모션 코드를 다시 선택해 주세요.",
    steps:["가입하거나 기존 계정으로 로그인","멤버십과 선택한 요금제 다시 확인","결제 후 사진과 상세 프로필 이용"],
    panel:"계정 확인만으로 결제되지 않습니다. 멤버십을 다시 선택해 주세요.",
  },
  messages:{
    label:"대화 이용",eyebrow:"MEMBER MESSAGES",title:"소중한 대화를\n이어가요.",
    description:"대화를 확인하려면 회원 계정이 필요합니다. 가입하거나 로그인한 뒤 내 프로필의 대화 메뉴를 확인해 주세요.",
    steps:["가입하거나 기존 계정으로 로그인","내 프로필에서 대화 메뉴 확인","연결된 인연과 대화 이어가기"],
    panel:"계정 확인 후 내 프로필의 대화 메뉴를 이용해 주세요.",
  },
  admin:{
    label:"관리자 로그인",eyebrow:"MANAGEMENT",title:"관리 화면에\n안전하게 접속해요.",
    description:"관리자 또는 파트너 계정으로 로그인해 주세요. 관리 화면은 해당 권한이 있는 계정만 이용할 수 있습니다.",
    steps:["관리 권한이 있는 계정으로 로그인","계정의 접근 권한 확인","허용된 관리 화면 이용"],
    panel:"관리 권한이 있는 계정으로 로그인해 주세요.",
  },
  member:{
    label:"회원 계정",eyebrow:"BEGIN WITH TRUST",title:"좋은 인연을 위한\n첫걸음을 시작해요.",
    description:"먼저 계정을 만들거나 로그인한 뒤 무료 익명 프로필을 작성할 수 있어요. 연락처는 공개 프로필에 표시되지 않습니다.",
    steps:["가입하거나 기존 계정으로 로그인","무료 익명 프로필 작성 및 제출","유료 멤버십으로 회원 사진과 상세 정보 열람"],
    panel:"이메일 주소 또는 휴대전화 번호로 계정을 확인해 주세요.",
  },
};

function SignupForm() {
  const searchParams=useSearchParams();
  const profileInReview=searchParams.get("profile")==="review";
  const membershipSignup=searchParams.get("intent")==="membership";
  const requestedReturnPath=searchParams.get("next");
  const returnPath=safeReturnPath(requestedReturnPath)??"/profile";
  const returnPathname=returnPath.split(/[?#]/,1)[0];
  const partnerSignup=!profileInReview&&!membershipSignup&&returnPath==="/partner";
  const advertiserSignup=!profileInReview&&!membershipSignup&&returnPath==="/online-fair/manage";
  const flow:SignupFlow=profileInReview?"profileReview":membershipSignup?"membership":partnerSignup?"partner":advertiserSignup?"advertiser":returnPathname==="/messages"?"messages":returnPathname==="/admin"?"admin":"member";
  const copy=flowCopy[flow];
  const oauthParams=new URLSearchParams();
  if(profileInReview)oauthParams.set("profile","review");
  if(membershipSignup&&!profileInReview)oauthParams.set("intent","membership");
  if(safeReturnPath(requestedReturnPath))oauthParams.set("next",returnPath);
  const oauthQuery=oauthParams.toString();
  const [partnerAccountReady,setPartnerAccountReady]=useState(false);
  const [mode,setMode]=useState<"signup"|"login">("signup");
  const [identifier,setIdentifier]=useState("");
  const [password,setPassword]=useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(()=>{
    const reason=searchParams.get("error");
    const provider=searchParams.get("provider");
    if(reason==="provider_unavailable")return `${provider??"소셜"} 로그인 연결 정보가 아직 설정되지 않았습니다.`;
    return reason?(partnerSignup?"파트너 가입을 완료하지 못했습니다. 다시 시도해 주세요.":"소셜 로그인을 완료하지 못했습니다. 다시 시도해 주세요."):"";
  });

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setPending(true);setError("");
    try{
      if(!partnerAccountReady){
        const response=await fetch("/api/auth/contact",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:mode,identifier,password})});
        const result=await response.json() as {error?:string};
        if(!response.ok){setError(result.error??"가입을 완료하지 못했습니다.");return}
        announceSessionChange();
        if(partnerSignup)setPartnerAccountReady(true);
        if(mode==="signup")void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"signup_completed",source:profileInReview?"profile_review":partnerSignup?"partner":"direct",path:"/signup"}),keepalive:true});
      }
      if(partnerSignup){
        const response=await fetch("/api/partner",{method:"POST",headers:{"x-partner-registration":"1"}});
        const result=await response.json() as {ok?:boolean;error?:string};
        if(!response.ok||result.ok!==true){setError(result.error??"계정은 준비되었지만 파트너 등록을 완료하지 못했습니다. 다시 시도해 주세요.");return}
      }
      window.location.assign(partnerSignup?"/admin":profileInReview?"/profile":returnPath);
    }catch{setError("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");}
    finally{setPending(false)}
  }

  return <div className={styles.page}>
    <header><BrandLogo/><span>{copy.label}</span></header>
    <main className={profileInReview?styles.profileFlowMain:undefined}>
      {profileInReview&&<aside className={`${profileStyles.steps} ${styles.flowSidebar}`}>
        <div className={profileStyles.stepsIntro}><p>프로필 등록</p><h2>마지막 단계</h2><span>계정 확인 후 내 프로필에서 작성 내용을 확인해 주세요.</span></div>
        <nav aria-label="가입 진행 단계"><ol className={profileStyles.stepList}>{signupSteps.map((name,index)=><li key={name} className={index===signupSteps.length-1?profileStyles.active:""} aria-current={index===signupSteps.length-1?"step":undefined}><span>{index===signupSteps.length-1?String(index+1).padStart(2,"0"):"✓"}</span><span>{name}</span></li>)}</ol></nav>
      </aside>}
      <div className={profileInReview?styles.profileFlowContent:styles.standardFlowContent}>
      <section className={`${styles.intro} ${profileInReview?styles.profileFlowIntro:""}`}><p>{copy.eyebrow}</p><h1>{copy.title}</h1><p>{copy.description}</p><ol className={`${styles.flowSteps} ${styles.desktopSteps}`} aria-label="다음 단계">{copy.steps.map((step,index)=><li key={step}><span>{String(index+1).padStart(2,"0")}</span><span>{step}</span></li>)}</ol><details className={styles.mobileSteps}><summary>다음 단계 보기</summary><ol className={styles.flowSteps}>{copy.steps.map((step,index)=><li key={step}><span>{String(index+1).padStart(2,"0")}</span><span>{step}</span></li>)}</ol></details></section>
      <section className={styles.panel}>
        <div className={styles.mode}><button type="button" disabled={partnerAccountReady} className={mode==="signup"?styles.active:""} onClick={()=>{setMode("signup");setError("")}}>회원가입</button><button type="button" disabled={partnerAccountReady} className={mode==="login"?styles.active:""} onClick={()=>{setMode("login");setError("")}}>로그인</button></div>
        {profileInReview&&<p className={styles.reviewStatus}><span/>작성 내용 · 이 브라우저에서 확인</p>}
        <div className={styles.panelHeading}><LockKeyhole aria-hidden="true"/><div><h2>{partnerAccountReady?"계정 준비 완료 · 파트너 등록":mode==="signup"?(profileInReview?"프로필과 연결할 계정 만들기":partnerSignup?"파트너 계정 만들기":advertiserSignup?"광고주 계정 만들기":"계정 만들기"):"다시 만나서 반가워요"}</h2><p>{copy.panel}</p></div></div>
        <form onSubmit={submit}>
          <label><span><Mail aria-hidden="true"/><Phone aria-hidden="true"/>이메일 또는 휴대전화</span><input autoComplete="username" disabled={partnerAccountReady} value={identifier} onChange={event=>setIdentifier(event.target.value)} placeholder="name@example.com 또는 01012345678" required/></label>
          <label><span><LockKeyhole aria-hidden="true"/>비밀번호</span><input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} disabled={partnerAccountReady} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} placeholder="8자 이상" required/></label>
          {error&&<p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} disabled={pending}>{pending?"처리 중...":partnerAccountReady?"파트너 등록 다시 시도":partnerSignup?(mode==="signup"?"가입하고 파트너 등록":"로그인하고 파트너 등록"):mode==="signup"?(profileInReview?"가입하고 내 프로필 보기":"가입하고 시작하기"):"로그인"}<ArrowRight aria-hidden="true"/></button>
        </form>
        {!partnerAccountReady&&<><div className={styles.divider}><span>또는 소셜 계정으로</span></div>
        <div className={styles.providers}>{providers.map(provider=><a className={provider.className} href={`/api/auth/oauth/${provider.id}${oauthQuery?`?${oauthQuery}`:""}`} key={provider.id}><b>{provider.mark}</b><span>{provider.label}</span></a>)}</div></>}
        <p className={styles.terms}>{partnerSignup?"계속하면 서비스 이용약관과 개인정보 처리방침에 동의하며 파트너로 등록됩니다. 실제 유료 결제에 따라 커미션이 발생하며 수익은 보장되지 않습니다.":"계속하면 서비스 이용약관과 개인정보 처리방침에 동의하게 됩니다."}</p>
      </section>
      </div>
    </main>
  </div>;
}

export default function SignupPage(){
  return <Suspense fallback={<div className={styles.page}><header><BrandLogo/><span>안전한 가입</span></header></div>}><SignupForm/></Suspense>;
}