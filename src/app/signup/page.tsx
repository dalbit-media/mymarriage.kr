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
  const [mode,setMode]=useState<"signup"|"login">("signup");
  const [identifier,setIdentifier]=useState("");
  const [password,setPassword]=useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(()=>{
    const reason=searchParams.get("error");
    const provider=searchParams.get("provider");
    if(reason==="provider_unavailable")return `${provider??"소셜"} 로그인 연결 정보가 아직 설정되지 않았습니다.`;
    return reason?"소셜 로그인을 완료하지 못했습니다. 다시 시도해 주세요.":"";
  });

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setPending(true);setError("");
    try{
      const response=await fetch("/api/auth/contact",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:mode,identifier,password})});
      const result=await response.json() as {error?:string};
      if(!response.ok){setError(result.error??"가입을 완료하지 못했습니다.");return}
      if(mode==="signup")void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"signup_completed",source:profileInReview?"profile_review":"direct",path:"/signup"}),keepalive:true});
      router.push(profileInReview?"/profile":returnPath);router.refresh();
    }catch{setError("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");}
    finally{setPending(false)}
  }

  return <div className={styles.page}>
    <header><BrandLogo/><span>안전한 가입</span></header>
    <main className={profileInReview?styles.profileFlowMain:undefined}>
      {profileInReview&&<aside className={`${profileStyles.steps} ${styles.flowSidebar}`}>
        <div className={profileStyles.stepsIntro}><p>프로필 등록</p><h1>마지막 단계</h1><span>계정을 만들면 작성한 프로필이 연결되고, 프로필 페이지로 이동합니다.</span></div>
        <nav aria-label="가입 진행 단계"><ol className={profileStyles.stepList}>{signupSteps.map((name,index)=><li key={name} className={index===signupSteps.length-1?profileStyles.active:""} aria-current={index===signupSteps.length-1?"step":undefined}><span>{index===signupSteps.length-1?String(index+1).padStart(2,"0"):"✓"}</span><span>{name}</span></li>)}</ol></nav>
      </aside>}
      <div className={profileInReview?styles.profileFlowContent:styles.standardFlowContent}>
      <section className={`${styles.intro} ${profileInReview?styles.profileFlowIntro:""}`}><p>{profileInReview?"FINAL STEP · ACCOUNT":"BEGIN WITH TRUST"}</p><h1>{profileInReview?<>프로필 작성 완료.<br/>마지막으로 계정을 만들어요.</>:<>진지한 만남은<br/>확인된 계정에서 시작합니다.</>}</h1><p>{profileInReview?"계정을 만들면 작성한 프로필이 자동으로 연결됩니다. 가입을 마치면 내 프로필 페이지로 이동해 작성 내용을 확인할 수 있어요.":"연락처는 공개 프로필에 표시되지 않습니다. 먼저 무료로 익명 프로필을 만들 수 있으며, 회원 사진과 상세 정보는 유료 멤버십 회원에게만 공개됩니다."}</p><dl>{profileInReview?<><div><dt>01</dt><dd>익명 프로필 작성 완료</dd></div><div><dt>02</dt><dd>계정을 만들어 작성한 프로필 연결</dd></div><div><dt>03</dt><dd>가입 완료 후 내 프로필 페이지로 이동</dd></div></>:<><div><dt>01</dt><dd>무료로 익명 프로필 작성</dd></div><div><dt>02</dt><dd>계정을 만들어 프로필 제출</dd></div><div><dt>03</dt><dd>유료 멤버십 결제 후 회원 사진·상세 프로필 열람</dd></div></>}</dl></section>
      <section className={styles.panel}>
        <div className={styles.mode}><button type="button" className={mode==="signup"?styles.active:""} onClick={()=>{setMode("signup");setError("")}}>회원가입</button><button type="button" className={mode==="login"?styles.active:""} onClick={()=>{setMode("login");setError("")}}>로그인</button></div>
        {profileInReview&&<p className={styles.reviewStatus}><span/>프로필 저장 완료 · 가입 후 계정에 연결</p>}
        <div className={styles.panelHeading}><LockKeyhole aria-hidden="true"/><div><h2>{mode==="signup"?(profileInReview?"프로필과 연결할 계정 만들기":"계정 만들기"):"다시 만나서 반가워요"}</h2><p>{profileInReview?"가입을 완료하면 내 프로필 페이지로 이동합니다.":"이메일 주소 또는 휴대전화 번호 하나만 있으면 됩니다."}</p></div></div>
        <form onSubmit={submit}>
          <label><span><Mail aria-hidden="true"/><Phone aria-hidden="true"/>이메일 또는 휴대전화</span><input autoComplete="username" value={identifier} onChange={event=>setIdentifier(event.target.value)} placeholder="name@example.com 또는 01012345678" required/></label>
          <label><span><LockKeyhole aria-hidden="true"/>비밀번호</span><input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} placeholder="8자 이상" required/></label>
          {error&&<p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} disabled={pending}>{pending?"처리 중...":mode==="signup"?(profileInReview?"가입하고 내 프로필 보기":"가입하고 시작하기"):"로그인"}<ArrowRight aria-hidden="true"/></button>
        </form>
        <div className={styles.divider}><span>또는 소셜 계정으로</span></div>
        <div className={styles.providers}>{providers.map(provider=><a className={provider.className} href={`/api/auth/oauth/${provider.id}`} key={provider.id}><b>{provider.mark}</b><span>{provider.label}</span></a>)}</div>
        <p className={styles.terms}>계속하면 서비스 이용약관과 개인정보 처리방침에 동의하게 됩니다.</p>
      </section>
      </div>
    </main>
  </div>;
}

export default function SignupPage(){
  return <Suspense fallback={<div className={styles.page}><header><BrandLogo/><span>안전한 가입</span></header></div>}><SignupForm/></Suspense>;
}