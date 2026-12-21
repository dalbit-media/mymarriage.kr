"use client";

import { ArrowRight, LockKeyhole, Mail, Phone } from "lucide-react";
import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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

function SignupForm() {
  const router = useRouter();
  const searchParams=useSearchParams();
  const profileInReview=searchParams.get("profile")==="review";
  const requestedReturnPath=searchParams.get("next");
  const returnPath=requestedReturnPath&&requestedReturnPath.startsWith("/")&&!requestedReturnPath.startsWith("//")&&!requestedReturnPath.includes("\\")?requestedReturnPath:"/profile";
  const partnerSignup=!profileInReview&&returnPath==="/partner";
  const advertiserSignup=!profileInReview&&returnPath==="/online-fair/manage";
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
        if(partnerSignup)setPartnerAccountReady(true);
        if(mode==="signup")void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"signup_completed",source:profileInReview?"profile_review":partnerSignup?"partner":"direct",path:"/signup"}),keepalive:true});
      }
      if(partnerSignup){
        const response=await fetch("/api/partner",{method:"POST",headers:{"x-partner-registration":"1"}});
        const result=await response.json() as {ok?:boolean;error?:string};
        if(!response.ok||result.ok!==true){setError(result.error??"계정은 준비되었지만 파트너 등록을 완료하지 못했습니다. 다시 시도해 주세요.");return}
      }
      router.push(partnerSignup?"/admin":profileInReview?"/profile":returnPath);router.refresh();
    }catch{setError("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");}
    finally{setPending(false)}
  }

  return <div className={styles.page}>
    <header><BrandLogo/><span>{partnerSignup?"파트너 가입":advertiserSignup?"광고주 가입":"안전한 가입"}</span></header>
    <main className={profileInReview?styles.profileFlowMain:undefined}>
      {profileInReview&&<aside className={`${profileStyles.steps} ${styles.flowSidebar}`}>
        <div className={profileStyles.stepsIntro}><p>프로필 등록</p><h1>마지막 단계</h1><span>계정을 만들면 작성한 프로필이 연결되고, 프로필 페이지로 이동합니다.</span></div>
        <nav aria-label="가입 진행 단계"><ol className={profileStyles.stepList}>{signupSteps.map((name,index)=><li key={name} className={index===signupSteps.length-1?profileStyles.active:""} aria-current={index===signupSteps.length-1?"step":undefined}><span>{index===signupSteps.length-1?String(index+1).padStart(2,"0"):"✓"}</span><span>{name}</span></li>)}</ol></nav>
      </aside>}
      <div className={profileInReview?styles.profileFlowContent:styles.standardFlowContent}>
      <section className={`${styles.intro} ${profileInReview?styles.profileFlowIntro:""}`}><p>{profileInReview?"FINAL STEP · ACCOUNT":partnerSignup?"PARTNER PROGRAM":advertiserSignup?"ONLINE FAIR ADS":"BEGIN WITH TRUST"}</p><h1>{profileInReview?<>프로필 작성 완료.<br/>마지막으로 계정을 만들어요.</>:partnerSignup?<>내 속도로 키우는<br/>장기 파트너 비즈니스.</>:advertiserSignup?<>온라인 박람회에서<br/>브랜드를 소개하세요.</>:<>진지한 만남은<br/>확인된 계정에서 시작합니다.</>}</h1><p>{profileInReview?"계정을 만들면 작성한 프로필이 자동으로 연결됩니다. 가입을 마치면 내 프로필 페이지로 이동해 작성 내용을 확인할 수 있어요.":partnerSignup?"계정과 파트너 등록을 한 번에 완료하세요. 매칭 프로필은 필요하지 않습니다. 소개 고객의 유료 결제에 평생 최소 10% 커미션이 적립되며, 우수 성과 파트너에게는 추가 커미션을 제공합니다.":advertiserSignup?"가입 또는 로그인 후 광고 관리 권한을 등록하세요. 현재 광고와 잔액은 이 브라우저에만 저장되는 데모입니다.":"연락처는 공개 프로필에 표시되지 않습니다. 먼저 무료로 익명 프로필을 만들 수 있으며, 회원 사진과 상세 정보는 유료 멤버십 회원에게만 공개됩니다."}</p><dl>{profileInReview?<><div><dt>01</dt><dd>익명 프로필 작성 완료</dd></div><div><dt>02</dt><dd>계정을 만들어 작성한 프로필 연결</dd></div><div><dt>03</dt><dd>가입 완료 후 내 프로필 페이지로 이동</dd></div></>:partnerSignup?<><div><dt>01</dt><dd>계정을 만들고 무료 파트너 등록</dd></div><div><dt>02</dt><dd>내 소개 링크로 나에게 맞는 활동 시작</dd></div><div><dt>03</dt><dd>파트너 센터에서 고객과 커미션 확인</dd></div></>:advertiserSignup?<><div><dt>01</dt><dd>가입 또는 로그인</dd></div><div><dt>02</dt><dd>광고 관리 권한 등록</dd></div><div><dt>03</dt><dd>광고 관리 화면에서 데모 체험</dd></div></>:<><div><dt>01</dt><dd>무료로 익명 프로필 작성</dd></div><div><dt>02</dt><dd>계정을 만들어 프로필 제출</dd></div><div><dt>03</dt><dd>유료 멤버십 결제 후 회원 사진·상세 프로필 열람</dd></div></>}</dl></section>
      <section className={styles.panel}>
        <div className={styles.mode}><button type="button" disabled={partnerAccountReady} className={mode==="signup"?styles.active:""} onClick={()=>{setMode("signup");setError("")}}>회원가입</button><button type="button" disabled={partnerAccountReady} className={mode==="login"?styles.active:""} onClick={()=>{setMode("login");setError("")}}>로그인</button></div>
        {profileInReview&&<p className={styles.reviewStatus}><span/>프로필 저장 완료 · 가입 후 계정에 연결</p>}
        <div className={styles.panelHeading}><LockKeyhole aria-hidden="true"/><div><h2>{partnerAccountReady?"계정 준비 완료 · 파트너 등록":mode==="signup"?(profileInReview?"프로필과 연결할 계정 만들기":partnerSignup?"파트너 계정 만들기":advertiserSignup?"광고주 계정 만들기":"계정 만들기"):"다시 만나서 반가워요"}</h2><p>{profileInReview?"가입을 완료하면 내 프로필 페이지로 이동합니다.":partnerSignup?"가입 또는 로그인 후 파트너로 등록되고 파트너 센터로 이동합니다.":advertiserSignup?"가입 또는 로그인 후 광고 관리 권한을 등록할 수 있습니다.":"이메일 주소 또는 휴대전화 번호 하나만 있으면 됩니다."}</p></div></div>
        <form onSubmit={submit}>
          <label><span><Mail aria-hidden="true"/><Phone aria-hidden="true"/>이메일 또는 휴대전화</span><input autoComplete="username" disabled={partnerAccountReady} value={identifier} onChange={event=>setIdentifier(event.target.value)} placeholder="name@example.com 또는 01012345678" required/></label>
          <label><span><LockKeyhole aria-hidden="true"/>비밀번호</span><input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} disabled={partnerAccountReady} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} placeholder="8자 이상" required/></label>
          {error&&<p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} disabled={pending}>{pending?"처리 중...":partnerAccountReady?"파트너 등록 다시 시도":partnerSignup?(mode==="signup"?"가입하고 파트너 등록":"로그인하고 파트너 등록"):mode==="signup"?(profileInReview?"가입하고 내 프로필 보기":"가입하고 시작하기"):"로그인"}<ArrowRight aria-hidden="true"/></button>
        </form>
        {!partnerAccountReady&&<><div className={styles.divider}><span>또는 소셜 계정으로</span></div>
        <div className={styles.providers}>{providers.map(provider=><a className={provider.className} href={`/api/auth/oauth/${provider.id}${partnerSignup?"?next=%2Fpartner":advertiserSignup?"?next=%2Fonline-fair%2Fmanage":""}`} key={provider.id}><b>{provider.mark}</b><span>{provider.label}</span></a>)}</div></>}
        <p className={styles.terms}>{partnerSignup?"계속하면 서비스 이용약관과 개인정보 처리방침에 동의하며 파트너로 등록됩니다. 실제 유료 결제에 따라 커미션이 발생하며 수익은 보장되지 않습니다.":"계속하면 서비스 이용약관과 개인정보 처리방침에 동의하게 됩니다."}</p>
      </section>
      </div>
    </main>
  </div>;
}

export default function SignupPage(){
  return <Suspense fallback={<div className={styles.page}><header><BrandLogo/><span>안전한 가입</span></header></div>}><SignupForm/></Suspense>;
}