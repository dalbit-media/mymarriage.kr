"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getAllUniversities } from "korea-universities";
import { ChangeEvent, useEffect, useState } from "react";
import BrandLogo from "../brand-logo";
import { seedProfiles } from "../catalog-data";
import PaymentModal, { MembershipPlan } from "../payment-modal";
import ProfileCard from "../profile-card";
import approvedNounData from "./approved-nouns.json";
import emojiData from "./emoji-data.json";
import enhancements from "./profile-enhancements.module.css";
import nicknamePool from "./nickname-pool.json";
import profileData from "./profile-data.json";
import styles from "./profile.module.css";

type Profile = {
  role:string; age:string; height:string; weight:string; body:string; photos:string[];
  personality:string[]; mbti:string; emojis:string[]; job:string; industry:string;
  education:string; school:string; income:string; worth:string; bio:string;
  location:string; locations:string[]; relocation:string; marriageHistory:string; marriageTiming:string; children:string;
  hasChildren:string; existingChildrenCount:string; custody:string;
  dualIncome:string; housing:string; religion:string; smoking:string; drinking:string;
  nickname:string;
};

type NicknameRegistryEntry={name:string;owner:string};
type Interest={id:string;message:string;status:"new"|"accepted"|"declined";created_at:string;sender_name:string;sender_role:string;sender_age:string};
type MatchedProfile={id:string;created_at:string;name:string;role:string;age:string;location:string;locations:string[];standout:string;bio:string;emojis:string[];image:string;personality:string[];mbti:string;marriage_timing:string;children:string};

function normalizeMatches(matches:MatchedProfile[]){return matches.map(match=>({...match,age:[match.age,match.standout].filter(Boolean).join(" · "),location:(match.locations.length?match.locations:[match.location]).filter(Boolean).join(" · ")}));}

const initial:Profile={role:"",age:"",height:"",weight:"",body:"",photos:[],personality:[],mbti:"",emojis:[],job:"",industry:"",education:"",school:"",income:"",worth:"",bio:"",location:"",locations:[],relocation:"",marriageHistory:"",marriageTiming:"",children:"",hasChildren:"",existingChildrenCount:"",custody:"",dualIncome:"",housing:"",religion:"",smoking:"",drinking:"",nickname:""};
const {options,stepNames}=profileData;
const collegeEducationLevels=new Set(["대학 재학·휴학","전문학사","학사","석사 재학","석사","박사 재학","박사"]);
const schools=[...new Set(getAllUniversities().map(({nameKr})=>nameKr.replace("가톨 릭","가톨릭").trim()))].sort((left,right)=>left.localeCompare(right,"ko"));
const hasCollegeEducation=(education:string)=>collegeEducationLevels.has(education);
const emojis=Object.values(emojiData.categories).flat();
const adjectiveForms=(stem:string)=>stem.endsWith("적")?[`${stem}인`,`${stem}이었던`,`${stem}일`,`${stem}이던`]:[`${stem}한`,`${stem}했던`,`${stem}할`,`${stem}하던`];
const firstNicknameWords=[...new Set([...nicknamePool.adjectiveStemGroups.flat().flatMap(adjectiveForms),...nicknamePool.directAdjectives])].sort((a,b)=>a.length-b.length||a.localeCompare(b,"ko"));
const secondNicknameWords=[...new Set(Object.values(approvedNounData.categories).flat())].sort((a,b)=>a.length-b.length||a.localeCompare(b,"ko"));
const nicknameIndexesByLength=new Map<number,number[]>();
for(let firstIndex=0;firstIndex<firstNicknameWords.length;firstIndex++)for(let secondIndex=0;secondIndex<secondNicknameWords.length;secondIndex++){
  const length=firstNicknameWords[firstIndex].length+secondNicknameWords[secondIndex].length+1;
  const indexes=nicknameIndexesByLength.get(length);
  if(indexes)indexes.push(firstIndex*secondNicknameWords.length+secondIndex);
  else nicknameIndexesByLength.set(length,[firstIndex*secondNicknameWords.length+secondIndex]);
}
const nicknameRegistryKey="na-ui-gyeol-used-nicknames";
const nicknameSuggestionHistoryKey="na-ui-gyeol-nickname-suggestions";
const pendingProfileKey="na-ui-gyeol-pending-profile";
const profileCategoryEntries=Object.entries(nicknamePool.profileCategoryMap) as [keyof Profile,{adjectives:string[];nouns:string[]} ][];
const emojiFieldEntries=Object.entries(emojiData.fieldCategories) as [keyof Profile,string[]][];
const adjectiveCategoryEntries=Object.entries(nicknamePool.adjectiveCategories) as [string,string[]][];
const nounCategoryEntries=Object.entries(approvedNounData.categories) as [string,string[]][];
const emojiCategoryEntries=Object.entries(emojiData.categories) as [string,string[]][];

function hashText(value:string){let hash=2166136261;for(let index=0;index<value.length;index++){hash^=value.charCodeAt(index);hash=Math.imul(hash,16777619);}return hash>>>0;}

function addCategoryScores(scores:Map<string,number>,categories:string[],hash:number){
  categories.forEach((category,index)=>scores.set(category,(scores.get(category)??0)+1+((hash>>>(index%4)*4)&3)));
  if(categories.length){const primary=categories[hash%categories.length];scores.set(primary,(scores.get(primary)??0)+5);}
}

function getRecommendationSignals(profile:Profile){
  const adjectiveScores=new Map<string,number>(); const nounScores=new Map<string,number>(); const emojiScores=new Map<string,number>(); let signature="";
  for(const [field,mapping] of profileCategoryEntries){
    const answer=profile[field]; const values=(Array.isArray(answer)?answer:[answer]).filter(Boolean) as string[];
    for(const value of values){
      const hash=hashText(`${field}:${value}`); signature+=`${field}:${value}|`;
      addCategoryScores(adjectiveScores,mapping.adjectives,hash);
      addCategoryScores(nounScores,mapping.nouns,hash>>>3);
    }
  }
  for(const [field,categories] of emojiFieldEntries){
    const answer=profile[field]; const values=(Array.isArray(answer)?answer:[answer]).filter(Boolean) as string[];
    values.forEach(value=>addCategoryScores(emojiScores,categories,hashText(`${field}:${value}:emoji`)));
  }
  return {adjectiveScores,nounScores,emojiScores,seed:hashText(signature)};
}

function categoryAffinity(word:string,entries:[string,string[]][],scores:Map<string,number>){
  return entries.reduce((total,[category,words])=>total+(words.includes(word)?scores.get(category)??0:0),0);
}

const adjectiveNounCompatibility={color:new Set(["nature","art","time"]),size:new Set(["nature","heart","growth"])};

function isNicknamePairCompatible(adjective:string,noun:string){
  const constrainedCategory=adjectiveCategoryEntries.find(([category,words])=>category in adjectiveNounCompatibility&&words.includes(adjective))?.[0] as keyof typeof adjectiveNounCompatibility|undefined;
  if(!constrainedCategory)return true;
  return nounCategoryEntries.some(([category,words])=>adjectiveNounCompatibility[constrainedCategory].has(category)&&words.includes(noun));
}

function recommendEmojis(profile:Profile){
  const signals=getRecommendationSignals({...profile,emojis:[]});
  return [...emojis].sort((left,right)=>{
    const leftScore=categoryAffinity(left,emojiCategoryEntries,signals.emojiScores)*1000+hashText(`${signals.seed}:${left}`)%1000;
    const rightScore=categoryAffinity(right,emojiCategoryEntries,signals.emojiScores)*1000+hashText(`${signals.seed}:${right}`)%1000;
    return rightScore-leftScore;
  }).slice(0,5);
}

function getNicknameRegistry(){
  try{return JSON.parse(localStorage.getItem(nicknameRegistryKey)??"[]") as NicknameRegistryEntry[];}catch{return[];}
}

function suggestUniqueNickname(profile:Profile,currentNickname=""){
  const used=new Set(getNicknameRegistry().map(entry=>entry.name));
  let recentSuggestions:string[]=[];
  try{recentSuggestions=JSON.parse(sessionStorage.getItem(nicknameSuggestionHistoryKey)??"[]") as string[];}catch{}
  recentSuggestions.forEach(nickname=>used.add(nickname));
  if(currentNickname)used.add(currentNickname);
  const signals=getRecommendationSignals(profile);
  const lengths=[...nicknameIndexesByLength.keys()].sort((a,b)=>a-b);
  const preferredLength=[5,7,6,8,9][recentSuggestions.length%5];
  const lengthGroups=[lengths.filter(length=>Math.abs(length-preferredLength)<=1),lengths];
  for(const rangeLengths of lengthGroups){
    let best:{nickname:string;score:number}|null=null;
    for(const length of rangeLengths){
      const indexes=nicknameIndexesByLength.get(length)??[];
      for(const index of indexes){
        const adjective=firstNicknameWords[Math.floor(index/secondNicknameWords.length)]; const noun=secondNicknameWords[index%secondNicknameWords.length];
        const nickname=`${adjective} ${noun}`;
        if(used.has(nickname)||!isNicknamePairCompatible(adjective,noun))continue;
        const score=categoryAffinity(adjective,adjectiveCategoryEntries,signals.adjectiveScores)*10000+categoryAffinity(noun,nounCategoryEntries,signals.nounScores)*10000+hashText(`${signals.seed}:${nickname}`)%10000;
        if(!best||score>best.score)best={nickname,score};
      }
    }
    if(best){try{sessionStorage.setItem(nicknameSuggestionHistoryKey,JSON.stringify([...recentSuggestions,best.nickname].slice(-100)));}catch{}return best.nickname;}
  }
  return "";
}

function preparePhoto(file:File){return new Promise<string>((resolve)=>{const reader=new FileReader();reader.onload=()=>{const source=String(reader.result);const image=new window.Image();image.onload=()=>{const canvas=document.createElement("canvas");canvas.width=720;canvas.height=900;const context=canvas.getContext("2d");if(!context){resolve(source);return}const scale=Math.max(canvas.width/image.width,canvas.height/image.height);const width=image.width*scale;const height=image.height*scale;context.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);resolve(canvas.toDataURL("image/jpeg",.78));};image.onerror=()=>resolve(source);image.src=source;};reader.onerror=()=>resolve("");reader.readAsDataURL(file);});}

function Choices({label,field,items,value,onSelect,multi=false,max=5}:{label:string;field:keyof Profile;items:string[];value:string|string[];onSelect:(field:keyof Profile,value:string,multi?:boolean,max?:number)=>void;multi?:boolean;max?:number}){
  return <fieldset><legend>{label}{multi&&<small>{(value as string[]).length}/{max}</small>}</legend><div className={styles.choices}>{items.map(item=><button type="button" className={(Array.isArray(value)?value.includes(item):value===item)?styles.selected:""} key={item} onClick={()=>onSelect(field,item,multi,max)}>{item}</button>)}</div></fieldset>;
}

export default function ProfilePage(){
  const router=useRouter();
  const [step,setStep]=useState(1); const [profile,setProfile]=useState<Profile>(initial); const [query,setQuery]=useState(""); const [schoolOpen,setSchoolOpen]=useState(false); const [error,setError]=useState(""); const [saved,setSaved]=useState(false); const [nicknameEdited,setNicknameEdited]=useState(false);
  const [loading,setLoading]=useState(true); const [hasSavedProfile,setHasSavedProfile]=useState(false); const [editing,setEditing]=useState(false); const [dashboardTab,setDashboardTab]=useState<"profile"|"browse"|"interests"|"matches">("profile"); const [interests,setInterests]=useState<Interest[]>([]); const [matches,setMatches]=useState<MatchedProfile[]>([]); const [paymentOpen,setPaymentOpen]=useState(false);
  useEffect(()=>{void (async()=>{try{
    const sessionResponse=await fetch("/api/auth/session",{cache:"no-store"});
    const sessionResult=await sessionResponse.json() as {user:unknown|null};
    if(!sessionResult.user){setLoading(false);return}
    const profileResponse=await fetch("/api/profile",{cache:"no-store"});
    const profileResult=await profileResponse.json() as {profile:Profile|null};
    let savedProfile=profileResult.profile;
    if(!savedProfile){
      try{
        const pendingProfile=localStorage.getItem(pendingProfileKey);
        if(pendingProfile){
          const parsedProfile=JSON.parse(pendingProfile) as Profile;
          const importResponse=await fetch("/api/profile",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(parsedProfile)});
          if(importResponse.ok){savedProfile=parsedProfile;localStorage.removeItem(pendingProfileKey)}
        }
      }catch{}
    }
    if(savedProfile){const hydrated={...initial,...savedProfile,locations:savedProfile.locations?.length?savedProfile.locations:savedProfile.location?[savedProfile.location]:[]};setProfile(hydrated);setQuery(savedProfile.school??"");setHasSavedProfile(true)}
    const interestResponse=await fetch("/api/interests",{cache:"no-store"});
    if(interestResponse.ok){const interestResult=await interestResponse.json() as {interests:Interest[];matches:MatchedProfile[]};setInterests(interestResult.interests);setMatches(normalizeMatches(interestResult.matches))}
    setLoading(false);
  }catch{setError("프로필을 불러오지 못했습니다.");setLoading(false)}})()},[]);
  const select=(field:keyof Profile,value:string,multi=false,max=5)=>{setError("");if(field==="education"&&!hasCollegeEducation(value)){setQuery("");setSchoolOpen(false)}setProfile(current=>{if(!multi)return{...current,[field]:value,...(field==="education"&&!hasCollegeEducation(value)?{school:""}:{}),...(field==="hasChildren"&&value==="없어요"?{existingChildrenCount:"",custody:""}:{})};const list=current[field] as string[];const updated=list.includes(value)?list.filter(x=>x!==value):list.length<max?[...list,value]:list;return{...current,[field]:updated,...(field==="locations"?{location:updated[0]??""}:{})};});};
  const selectEmoji=(emoji:string)=>{setError("");setSaved(false);setProfile(current=>({
    ...current,
    emojis:current.emojis.includes(emoji)?current.emojis.filter(item=>item!==emoji):current.emojis.length<5?[...current.emojis,emoji]:[...current.emojis.slice(1),emoji],
  }));};
  const suggestions=query.length>1?schools.filter(name=>query.toLowerCase().split(" ").every(token=>name.toLowerCase().includes(token))).slice(0,10):[];
  const addPhotos=async(event:ChangeEvent<HTMLInputElement>)=>{const files=[...event.target.files??[]].slice(0,3-profile.photos.length);event.target.value="";const photos=(await Promise.all(files.map(preparePhoto))).filter(Boolean);setProfile(p=>({...p,photos:[...p.photos,...photos].slice(0,3)}));};
  const validate=()=>{const required=step===1?[profile.role,profile.age,profile.height,profile.weight,profile.body]:step===2?[profile.locations.length,profile.relocation,profile.job,profile.industry,profile.education,...(hasCollegeEducation(profile.education)?[profile.school]:[]),profile.income,profile.worth]:step===3?[profile.marriageHistory,profile.hasChildren,...(profile.hasChildren==="있어요"?[profile.existingChildrenCount,profile.custody]:[]),profile.marriageTiming,profile.children,profile.dualIncome,profile.housing,profile.religion,profile.smoking,profile.drinking]:step===4?[profile.personality.length,profile.mbti]:[profile.nickname.trim(),profile.emojis.length===5];if(required.some(value=>!value)){setError(step===5&&profile.emojis.length!==5?"이모지를 정확히 5개 선택해 주세요.":"모든 필수 항목을 선택해 주세요.");return false}if(step===5&&!/^[가-힣]+ [가-힣]+$/.test(profile.nickname.trim().replace(/\s+/g," "))){setError("닉네임은 한글 두 단어로 입력해 주세요.");return false}return true;};
  const next=async()=>{if(step<5&&validate()){if(step===4)setProfile(current=>{const recommendedEmojis=recommendEmojis(current);const recommendedProfile={...current,emojis:recommendedEmojis};return{...recommendedProfile,nickname:nicknameEdited?current.nickname:suggestUniqueNickname(recommendedProfile,current.nickname)}});setStep(step+1);window.scrollTo({top:0,behavior:"smooth"});}else if(step===5&&validate()){try{const nickname=profile.nickname.trim().replace(/\s+/g," ");const savedProfile={...profile,nickname};const response=await fetch("/api/profile",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(savedProfile)});if(response.status===401){localStorage.setItem(pendingProfileKey,JSON.stringify(savedProfile));void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"profile_submit",source:"guest",path:"/profile"}),keepalive:true});setProfile(savedProfile);setError("");setSaved(true);router.push("/signup?profile=review");return}const result=await response.json() as {error?:string};if(!response.ok){setError(result.error??"프로필을 저장하지 못했습니다.");return}void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"profile_submit",source:editing?"edit":"authenticated",path:"/profile"}),keepalive:true});setProfile(savedProfile);setError("");setSaved(true);setHasSavedProfile(true);setEditing(false);setDashboardTab("profile");window.scrollTo({top:0,behavior:"smooth"});}catch{setError("프로필을 저장하지 못했습니다. 네트워크 연결을 확인해 주세요.");}}};
  const updateInterest=async(id:string,status:"accepted"|"declined")=>{const response=await fetch("/api/interests",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id,status})});if(!response.ok)return;const refreshed=await fetch("/api/interests",{cache:"no-store"});if(refreshed.ok){const result=await refreshed.json() as {interests:Interest[];matches:MatchedProfile[]};setInterests(result.interests);setMatches(normalizeMatches(result.matches));}};
  const recordPaymentAttempt=(plan:MembershipPlan,price:number)=>{const telemetry={event:"payment_attempt",plan,price,source:"profile_card",timestamp:new Date().toISOString()};try{const previous=JSON.parse(localStorage.getItem("na-ui-gyeol-telemetry")??"[]") as unknown[];localStorage.setItem("na-ui-gyeol-telemetry",JSON.stringify([...previous,telemetry].slice(-50)));}catch{localStorage.setItem("na-ui-gyeol-telemetry",JSON.stringify([telemetry]));}void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(telemetry),keepalive:true}).catch(()=>undefined);};
  if(loading)return <div className={styles.loading}><BrandLogo/><p>내 프로필을 불러오고 있어요.</p></div>;
  if(hasSavedProfile&&!editing)return <div className={styles.dashboard}>
    <header><BrandLogo/><form action="/api/auth/logout" method="post"><button>로그아웃</button></form></header>
    <main><section className={styles.dashboardHero}><p>MY MATCH PROFILE</p><h1>{profile.nickname}</h1><span>{profile.role} · {profile.age} · {profile.locations.join(" · ")}</span><div><button className={dashboardTab==="profile"?styles.dashboardActive:""} onClick={()=>setDashboardTab("profile")}>내 프로필</button><button className={dashboardTab==="browse"?styles.dashboardActive:""} onClick={()=>setDashboardTab("browse")}>인연 둘러보기</button><button className={dashboardTab==="matches"?styles.dashboardActive:""} onClick={()=>setDashboardTab("matches")}>매칭된 인연 <b>{matches.length}</b></button><button className={dashboardTab==="interests"?styles.dashboardActive:""} onClick={()=>setDashboardTab("interests")}>받은 관심 <b>{interests.filter(item=>item.status==="new").length}</b></button></div></section>
      {dashboardTab==="profile"?<section className={`${styles.dashboardContent} ${styles.myProfileLayout}`}><div className={styles.myCardColumn}><span>MY PROFILE CARD</span><ProfileCard name={profile.nickname} meta={[profile.role,profile.age].filter(Boolean).join(" · ")} standout={[profile.school||profile.education,profile.industry||profile.job].filter(Boolean).join(" · ")} image={profile.photos[0]} emojis={profile.emojis} bio={profile.bio} tags={[...profile.personality,profile.mbti]} location={profile.locations.join(" · ")} marriage={[profile.marriageHistory,profile.marriageTiming].filter(Boolean).join(" · ")}/><button type="button" onClick={()=>{setEditing(true);setStep(1);setSaved(false)}}>프로필 수정</button></div><div className={styles.detailGrid}>{[
        ["기본 정보",[profile.role,profile.age,profile.height,profile.body].filter(Boolean).join(" · ")],["생활 기반",[...profile.locations,profile.relocation,profile.job,profile.industry].filter(Boolean).join(" · ")],["학력",[profile.education,profile.school].filter(Boolean).join(" · ")],["경제",[profile.income,profile.worth].filter(Boolean).join(" · ")],["결혼·자녀",[profile.marriageHistory,profile.hasChildren,profile.existingChildrenCount,profile.custody,profile.marriageTiming,profile.children].filter(Boolean).join(" · ")],["가정 계획",[profile.dualIncome,profile.housing].filter(Boolean).join(" · ")],["가치와 생활",[profile.religion,profile.smoking,profile.drinking].filter(Boolean).join(" · ")],["성향",[...profile.personality,profile.mbti].filter(Boolean).join(" · ")],
      ].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></section>:dashboardTab==="interests"?<section className={styles.dashboardContent}><div className={styles.interestHeading}><div><p>INCOMING INTEREST</p><h2>나에게 마음을 보낸 인연</h2></div><span>새로운 관심 {interests.filter(item=>item.status==="new").length}개</span></div>{interests.length?<div className={styles.interestList}>{interests.map(item=><article key={item.id}><div><span>{item.sender_name.slice(0,1)}</span></div><section><small>{new Date(item.created_at).toLocaleDateString("ko-KR")}</small><h3>{item.sender_name}</h3><p>{item.sender_role} · {item.sender_age}</p><blockquote>{item.message||"프로필이 마음에 들어 관심을 보냈어요."}</blockquote></section><aside>{item.status==="new"?<><button onClick={()=>void updateInterest(item.id,"accepted")}>관심 수락</button><button onClick={()=>void updateInterest(item.id,"declined")}>정중히 거절</button></>:<b>{item.status==="accepted"?"서로 알아보기로 했어요":"답변 완료"}</b>}</aside></article>)}</div>:<div className={styles.emptyInterests}><b>아직 도착한 관심이 없어요</b><p>프로필을 풍성하게 채우면 나와 맞는 인연이 발견하기 쉬워집니다.</p></div>}</section>:dashboardTab==="matches"?<section className={styles.dashboardContent}><div className={styles.interestHeading}><div><p>MUTUAL MATCHES</p><h2>서로 마음이 닿은 인연</h2></div><span>매칭된 인연 {matches.length}명</span></div>{matches.length?<div className={styles.unifiedCardGrid}>{matches.map(match=><ProfileCard key={match.id} name={match.name} meta={[match.role,match.age].filter(Boolean).join(" · ")} image={match.image} emojis={match.emojis} bio={match.bio} tags={[...match.personality,match.mbti]} location={match.location} marriage={[match.marriage_timing,match.children].filter(Boolean).join(" · ")}/>)}</div>:<div className={styles.emptyInterests}><b>아직 매칭된 인연이 없어요</b><p>받은 관심을 수락하면 서로 마음이 닿은 인연이 이곳에 표시됩니다.</p></div>}</section>:<section className={styles.dashboardContent}><div className={styles.browseHeading}><div><p>CURATED MATCH POOL</p><h2>새로운 인연 둘러보기</h2></div><span>검증된 프로필의 상세 정보는 멤버십으로 확인할 수 있어요.</span></div><div className={styles.unifiedCardGrid}>{seedProfiles.map(match=><ProfileCard key={match.name} name={match.name} meta={match.meta} image={match.image} emojis={match.emojis} bio={match.bio} tags={match.tags} location={match.tags[2]} locked onAction={()=>setPaymentOpen(true)}/>)}</div></section>}
    </main>
    <PaymentModal open={paymentOpen} mode="membership" onClose={()=>setPaymentOpen(false)} onMembershipAttempt={recordPaymentAttempt}/>
  </div>;
  return <div className={styles.page}>
    <header className={styles.header}><BrandLogo/><Link href="/">홈으로</Link></header>
    <main className={styles.layout}>
      <aside className={styles.steps}><p>PROFILE NOTE</p><h1>결혼을 그리는<br/>한 장의 소개</h1>{stepNames.map((name,index)=><button type="button" key={name} className={step===index+1?styles.active:""}><span>0{index+1}</span>{name}</button>)}</aside>
      <section className={styles.form}><div className={styles.progress}><span>{step} / 5</span><i><b style={{width:`${step*20}%`}}/></i><span>{step*20}%</span></div>
        {step===1&&<><div className={styles.heading}><span>01</span><div><h2>기본 정보를 알려주세요</h2><p>정확한 수치 대신 편안한 범위로 선택해요.</p></div></div><Choices label="나는 누구인가요?" field="role" items={options.role} value={profile.role} onSelect={select}/><fieldset><legend>프로필 사진 <small>{profile.photos.length}/3 · 카탈로그 등록은 3장 필수</small></legend><div className={styles.photos}>{profile.photos.map((photo,index)=><div key={photo}><Image src={photo} alt={`프로필 사진 ${index+1}`} width={108} height={135} unoptimized/><button type="button" onClick={()=>setProfile(p=>({...p,photos:p.photos.filter((_,i)=>i!==index)}))}>×</button></div>)}{profile.photos.length<3&&<label><input type="file" multiple accept="image/*" onChange={addPhotos}/><b>＋</b><span>사진 추가</span></label>}</div><p className={styles.photoNote}>지금 건너뛰어도 괜찮아요. 카탈로그 공개 전 최소 3장을 추가해야 합니다.</p></fieldset><Choices label="나이대" field="age" items={options.age} value={profile.age} onSelect={select}/><Choices label="키" field="height" items={options.height} value={profile.height} onSelect={select}/><Choices label="몸무게" field="weight" items={options.weight} value={profile.weight} onSelect={select}/><Choices label="체형" field="body" items={options.body} value={profile.body} onSelect={select}/></>}
        {step===2&&<>
          <div className={styles.heading}><span>02</span><div><h2>함께할 생활의 기반</h2><p>거리와 일상 조건을 미리 솔직하게 나눠요.</p></div></div>
          <Choices label="생활·이동을 고려하는 지역 · 최대 3곳" field="locations" items={options.location} value={profile.locations} onSelect={select} multi max={3}/>
          <Choices label="결혼을 위한 지역 이동" field="relocation" items={options.relocation} value={profile.relocation} onSelect={select}/>
          <Choices label="직업 형태" field="job" items={options.job} value={profile.job} onSelect={select}/>
          <Choices label="업종·분야" field="industry" items={options.industry} value={profile.industry} onSelect={select}/>
          <Choices label="최종 학력" field="education" items={options.education} value={profile.education} onSelect={select}/>
          {hasCollegeEducation(profile.education)&&<fieldset><legend>대학교</legend><div className={styles.schoolSearch}><input value={query} placeholder="학교명을 한글로 검색" onFocus={()=>setSchoolOpen(true)} onChange={event=>{setQuery(event.target.value);setProfile(current=>({...current,school:""}));setSchoolOpen(true)}}/><button type="button" onClick={()=>{setProfile(current=>({...current,school:query.trim()}));setSchoolOpen(false)}}>직접 입력</button>{schoolOpen&&suggestions.length>0&&<div>{suggestions.map(name=><button type="button" key={name} onClick={()=>{setQuery(name);setProfile(current=>({...current,school:name}));setSchoolOpen(false)}}>{name}</button>)}</div>}</div></fieldset>}
          <Choices label="연소득 · 세전" field="income" items={options.income} value={profile.income} onSelect={select}/>
          <Choices label="예상 순자산" field="worth" items={options.worth} value={profile.worth} onSelect={select}/>
        </>}
        {step===3&&<>
          <div className={styles.heading}><span>03</span><div><h2>우리가 그릴 결혼 생활</h2><p>정답보다 서로의 방향이 맞는지가 중요해요.</p></div></div>
          <Choices label="이번 결혼은 어떤 시작인가요?" field="marriageHistory" items={options.marriageHistory} value={profile.marriageHistory} onSelect={select}/>
          <Choices label="현재 자녀가 있나요?" field="hasChildren" items={options.hasChildren} value={profile.hasChildren} onSelect={select}/>
          {profile.hasChildren==="있어요"&&<><Choices label="현재 자녀 수" field="existingChildrenCount" items={options.existingChildrenCount} value={profile.existingChildrenCount} onSelect={select}/><Choices label="양육·친권 상황" field="custody" items={options.custody} value={profile.custody} onSelect={select}/></>}
          <Choices label="희망하는 결혼 시기" field="marriageTiming" items={options.marriageTiming} value={profile.marriageTiming} onSelect={select}/>
          <Choices label="생각하고 있는 자녀 수" field="children" items={options.children} value={profile.children} onSelect={select}/>
          <Choices label="맞벌이와 육아 계획" field="dualIncome" items={options.dualIncome} value={profile.dualIncome} onSelect={select}/>
          <Choices label="결혼 후 주거 계획" field="housing" items={options.housing} value={profile.housing} onSelect={select}/>
          <Choices label="종교와 가치관" field="religion" items={options.religion} value={profile.religion} onSelect={select}/>
          <Choices label="흡연" field="smoking" items={options.smoking} value={profile.smoking} onSelect={select}/>
          <Choices label="음주" field="drinking" items={options.drinking} value={profile.drinking} onSelect={select}/>
        </>}
        {step===4&&<>
          <div className={styles.heading}><span>04</span><div><h2>마음의 결을 들려주세요</h2><p>성격과 관계에서 중요하게 여기는 모습을 표현해요.</p></div></div>
          <Choices label="나를 설명하는 성격 · 최대 5개" field="personality" items={options.personality} value={profile.personality} onSelect={select} multi/>
          <Choices label="MBTI" field="mbti" items={options.mbti} value={profile.mbti} onSelect={select}/>
          <fieldset><legend>결혼을 생각하는 나의 소개 <small>{profile.bio.length}/180</small></legend><textarea maxLength={180} value={profile.bio} onChange={event=>setProfile(current=>({...current,bio:event.target.value}))} placeholder="함께 만들고 싶은 일상, 관계에서 중요하게 생각하는 것을 들려주세요."/></fieldset>
        </>}
        {step===5&&<>
          <div className={styles.heading}><span>05</span><div><h2>마지막으로 나답게 꾸며주세요</h2><p>닉네임과 이모지는 언제든 바꿀 수 있어요.</p></div></div>
          <fieldset><legend>익명 프로필 닉네임 <small>{profile.nickname.length}/16</small></legend><div className={enhancements.nicknameRow}><input className={enhancements.nicknameInput} maxLength={16} value={profile.nickname} onChange={event=>{setError("");setSaved(false);setNicknameEdited(true);setProfile(current=>({...current,nickname:event.target.value}))}} aria-label="익명 프로필 닉네임"/><button type="button" onClick={()=>{setNicknameEdited(false);setProfile(current=>({...current,nickname:suggestUniqueNickname(current,current.nickname)}))}}>새 이름 추천</button></div><p className={enhancements.nicknameNote}>모든 답변의 성향·생활·가치 점수를 반영해 아직 사용하지 않은 이름을 추천해요.</p></fieldset>
          <fieldset><legend>나를 닮은 이모지 5개 <small>{profile.emojis.length}/5 · 미리 골라두었어요</small></legend><div className={enhancements.selectedEmojis} aria-live="polite" aria-label="선택한 이모지">{Array.from({length:5},(_,index)=>profile.emojis[index]?<button type="button" aria-label={`${profile.emojis[index]} 선택 해제`} onClick={()=>selectEmoji(profile.emojis[index])} key={profile.emojis[index]}>{profile.emojis[index]}<small>×</small></button>:<span aria-label="빈 이모지 자리" key={`empty-${index}`}>＋</span>)}</div><div className={styles.emojiGrid}>{emojis.map(emoji=><button type="button" aria-pressed={profile.emojis.includes(emoji)} className={profile.emojis.includes(emoji)?styles.selected:""} key={emoji} onClick={()=>selectEmoji(emoji)}>{emoji}</button>)}</div></fieldset>
          <div className={styles.review}>{[
            ["닉네임",profile.nickname],["사진",`${profile.photos.length}/3${profile.photos.length===3?" · 카탈로그 공개 가능":" · 공개 전 추가 필요"}`],
            ["기본",[profile.role,profile.age,profile.height,profile.weight,profile.body].join(" · ")],["생활",[...profile.locations,profile.relocation,profile.job,profile.industry].join(" · ")],
            ["학력",[profile.education,...(hasCollegeEducation(profile.education)?[profile.school]:[])].filter(Boolean).join(" · ")],["경제",[profile.income,profile.worth].join(" · ")],["결혼 경험",profile.marriageHistory],["현재 자녀",[profile.hasChildren,profile.existingChildrenCount,profile.custody].filter(Boolean).join(" · ")],["결혼 시기",profile.marriageTiming],["자녀 계획",profile.children],
            ["가정 계획",[profile.dualIncome,profile.housing].join(" · ")],["생활 가치",[profile.religion,profile.smoking,profile.drinking].join(" · ")],
            ["성향",[...profile.personality,profile.mbti].join(" · ")],["이모지",profile.emojis.join(" ")],["소개",profile.bio||"작성하지 않음"],
          ].map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>
          {saved&&<p className={styles.saved}>프로필을 안전하게 저장했습니다.</p>}
        </>}
        {error&&<p className={styles.error}>{error}</p>}<div className={styles.actions}><button type="button" disabled={step===1} onClick={()=>{setError("");setStep(step-1)}}>이전</button><button type="button" onClick={next}>{step===5?"프로필 제출하기":"다음 단계 →"}</button></div>
      </section>
      <aside className={styles.preview}><p>LIVE PREVIEW</p><article><div className={styles.previewPhoto}>{profile.photos[0]?<Image src={profile.photos[0]} alt="대표 프로필" width={390} height={360} unoptimized/>:<span>결<small>사진을 추가해 주세요</small></span>}</div><section><h3>{profile.nickname||"새로운 인연"}</h3><p>{[profile.role||"예비 신랑·신부",profile.age||"나이대",profile.school||profile.education,profile.industry||profile.job].filter(Boolean).join(" · ")}</p><strong>{profile.emojis.join(" ")}</strong><blockquote>“{profile.bio||"함께 만들고 싶은 일상을 들려주세요."}”</blockquote><div>{profile.personality.slice(0,3).map(item=><span key={item}>{item}</span>)}</div><dl><dt>지역</dt><dd>{profile.locations.join(" · ")||"선택 전"}</dd><dt>결혼</dt><dd>{[profile.marriageHistory,profile.marriageTiming].filter(Boolean).join(" · ")||"선택 전"}</dd></dl></section></article></aside>
    </main>
  </div>;
}