"use client";

import { ArrowRight, LockKeyhole, Mail, Phone } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import BrandLogo from "../brand-logo";
import styles from "./signup.module.css";

const providers = [
  { id: "kakao", label: "카카오로 계속하기", mark: "K", className: styles.kakao },
  { id: "naver", label: "네이버로 계속하기", mark: "N", className: styles.naver },
  { id: "google", label: "Google로 계속하기", mark: "G", className: styles.google },
  { id: "apple", label: "Apple로 계속하기", mark: "●", className: styles.apple },
];

export default function SignupPage() {
  const router = useRouter();
  const [profileInReview]=useState(()=>typeof window!=="undefined"&&new URLSearchParams(window.location.search).get("profile")==="review");
  const [mode,setMode]=useState<"signup"|"login">("signup");
  const [identifier,setIdentifier]=useState("");
  const [password,setPassword]=useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(()=>{
    if(typeof window==="undefined")return "";
    const params=new URLSearchParams(window.location.search);
    const reason=params.get("error");
    const provider=params.get("provider");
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
      router.push("/profile");router.refresh();
    }catch{setError("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");}
    finally{setPending(false)}
  }

  return <div className={styles.page}>
    <header><BrandLogo/><span>안전한 가입</span></header>
    <main>
      <section className={styles.intro}><p>{profileInReview?"PROFILE RECEIVED":"BEGIN WITH TRUST"}</p><h1>{profileInReview?<>프로필 작성 완료.<br/>이제 검토를 시작할게요.</>:<>진지한 만남은<br/>확인된 계정에서 시작합니다.</>}</h1><p>{profileInReview?"작성한 프로필은 안전하게 보관되어 있어요. 계정을 만들면 검토 상태와 나에게 온 관심을 놓치지 않고 확인할 수 있습니다.":"연락처는 공개 프로필에 표시되지 않습니다. 먼저 나만의 익명 프로필을 만들고, 가입 후 받은 관심을 확인할 수 있어요."}</p><dl>{profileInReview?<><div><dt>01</dt><dd>작성한 프로필을 계정에 안전하게 연결</dd></div><div><dt>02</dt><dd>프로필 검토와 공개 상태 확인</dd></div><div><dt>03</dt><dd>나에게 온 관심을 실시간으로 확인</dd></div></>:<><div><dt>01</dt><dd>익명 프로필 먼저 작성</dd></div><div><dt>02</dt><dd>계정을 만들어 프로필 제출</dd></div><div><dt>03</dt><dd>나에게 온 관심을 한곳에서 확인</dd></div></>}</dl></section>
      <section className={styles.panel}>
        <div className={styles.mode}><button type="button" className={mode==="signup"?styles.active:""} onClick={()=>{setMode("signup");setError("")}}>회원가입</button><button type="button" className={mode==="login"?styles.active:""} onClick={()=>{setMode("login");setError("")}}>로그인</button></div>
        {profileInReview&&<p className={styles.reviewStatus}><span/>프로필 검토 대기 중</p>}
        <div className={styles.panelHeading}><LockKeyhole aria-hidden="true"/><div><h2>{mode==="signup"?(profileInReview?"관심 알림 받을 계정 만들기":"계정 만들기"):"다시 만나서 반가워요"}</h2><p>{profileInReview?"가입하면 작성한 프로필이 자동으로 연결됩니다.":"이메일 주소 또는 휴대전화 번호 하나만 있으면 됩니다."}</p></div></div>
        <form onSubmit={submit}>
          <label><span><Mail aria-hidden="true"/><Phone aria-hidden="true"/>이메일 또는 휴대전화</span><input autoComplete="username" value={identifier} onChange={event=>setIdentifier(event.target.value)} placeholder="name@example.com 또는 01012345678" required/></label>
          <label><span><LockKeyhole aria-hidden="true"/>비밀번호</span><input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} placeholder="8자 이상" required/></label>
          {error&&<p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} disabled={pending}>{pending?"처리 중...":mode==="signup"?(profileInReview?"가입하고 검토 상태 확인":"가입하고 시작하기"):"로그인"}<ArrowRight aria-hidden="true"/></button>
        </form>
        <div className={styles.divider}><span>또는 소셜 계정으로</span></div>
        <div className={styles.providers}>{providers.map(provider=><a className={provider.className} href={`/api/auth/oauth/${provider.id}`} key={provider.id}><b>{provider.mark}</b><span>{provider.label}</span></a>)}</div>
        <p className={styles.terms}>계속하면 서비스 이용약관과 개인정보 처리방침에 동의하게 됩니다.</p>
      </section>
    </main>
  </div>;
}