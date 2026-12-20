"use client";

import Image from "next/image";
import Link from "next/link";
import { LockKeyhole, Pencil } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { getAllUniversities } from "korea-universities";
import { ChangeEvent, Suspense, useEffect, useState } from "react";
import BrandLogo from "../brand-logo";
import { CatalogProfile, seedProfiles } from "../catalog-data";
import PaymentModal, { MembershipPlan } from "../payment-modal";
import ProfileCard, { GenderIcon } from "../profile-card";
import ProfileStatsPanel from "./profile-stats";
import ReceivedLikes from "./received-likes";
import MessageCenter from "../messages/message-center";
import ProfilePlaceholderPhoto from "../profile-placeholder-photo";
import ProfileCover, { isProfileCoverColor, isProfileCoverStyle, profileCoverColors, profileCoverStyles, ProfileCoverColor, ProfileCoverStyle } from "../profile-cover";
import { isProfileTheme, profileThemes, ProfileTheme } from "../profile-theme";
import approvedNounData from "./approved-nouns.json";
import emojiData from "./emoji-data.json";
import enhancements from "./profile-enhancements.module.css";
import nicknamePool from "./nickname-pool.json";
import profileData from "./profile-data.json";
import styles from "./profile.module.css";

type Profile = {
  role:string; age:string; height:string; weight:string; body:string; photos:string[];
  personality:string[]; mbti:string; emojis:string[]; job:string[]; industry:string[];
  education:string; schools:string[]; income:string; worth:string; bio:string;
  location:string; locations:string[]; relocation:string; marriageHistory:string; marriageTiming:string; children:string;
  hasChildren:string; existingChildrenCount:string; custody:string;
  dualIncome:string; housing:string; religion:string; smoking:string; drinking:string;
  nickname:string; coverPhoto:string; coverStyle:ProfileCoverStyle|""; coverColor:ProfileCoverColor|""; profileTheme:ProfileTheme|"";
};

type NicknameRegistryEntry={name:string;owner:string};
type Interest={id:string;message:string;status:"new"|"accepted"|"declined";created_at:string;sender_name:string;sender_role:string;sender_age:string;sender_user_id:string};
type MatchedProfile={id:string;profile_id:string;created_at:string;name:string;role:string;age:string;location:string;locations:string[];standout:string;bio:string;emojis:string[];image:string;personality:string[];mbti:string;marriage_timing:string;children:string;profile_theme:ProfileTheme|""};

function normalizeMatches(matches:MatchedProfile[]){return matches.map(match=>({...match,age:[match.age,match.standout].filter(Boolean).join(" · "),location:(match.locations.length?match.locations:[match.location]).filter(Boolean).join(" · ")}));}

const initial:Profile={role:"",age:"",height:"",weight:"",body:"",photos:[],personality:[],mbti:"",emojis:[],job:[],industry:[],education:"",schools:[],income:"",worth:"",bio:"",location:"",locations:[],relocation:"",marriageHistory:"",marriageTiming:"",children:"",hasChildren:"",existingChildrenCount:"",custody:"",dualIncome:"",housing:"",religion:"",smoking:"",drinking:"",nickname:"",coverPhoto:"",coverStyle:"",coverColor:"",profileTheme:""};
// Older drafts and profiles can still contain retired stock-photo selections.
function withoutLegacyPlaceholder(profile:Profile&{placeholderPhotoId?:unknown}){const normalized={...profile};delete normalized.placeholderPhotoId;return normalized;}
type ProfileDraft={version:1;profile:Profile;step:number;furthestStepIndex:number;nicknameEdited:boolean};
const profileDraftKeyPrefix="na-ui-gyeol-profile-draft:";
const profileDraftStepIds=[1,2,3,4,5,7];
const profileDraftStorageKey=(userId:string)=>`${profileDraftKeyPrefix}${userId||"guest"}`;
const profileDraftStringFields=["role","age","height","weight","body","mbti","education","income","worth","bio","location","relocation","marriageHistory","marriageTiming","children","hasChildren","existingChildrenCount","custody","dualIncome","housing","religion","smoking","drinking","nickname","coverPhoto","coverStyle","coverColor","profileTheme"] as const;
const profileDraftArrayFields=["photos","personality","emojis","job","industry","schools","locations"] as const;
function isProfileDraft(value:unknown):value is ProfileDraft{
  if(typeof value!=="object"||value===null)return false;
  const draft=value as Record<string,unknown>;
  if(draft.version!==1||typeof draft.step!=="number"||typeof draft.furthestStepIndex!=="number"||!Number.isInteger(draft.furthestStepIndex)||draft.furthestStepIndex<0||draft.furthestStepIndex>=profileDraftStepIds.length||typeof draft.nicknameEdited!=="boolean")return false;
  const stepIndex=profileDraftStepIds.indexOf(draft.step);
  if(stepIndex<0||stepIndex>draft.furthestStepIndex||typeof draft.profile!=="object"||draft.profile===null)return false;
  const profile=draft.profile as Record<string,unknown>;
  return profileDraftStringFields.every(field=>typeof profile[field]==="string")
    &&profileDraftArrayFields.every(field=>Array.isArray(profile[field])&&profile[field].every(value=>typeof value==="string"));
}
function readProfileDraft(key:string):ProfileDraft|null{
  const serialized=localStorage.getItem(key);
  if(serialized===null)return null;
  let value:unknown;
  try{value=JSON.parse(serialized)}catch{localStorage.removeItem(key);throw new Error("저장된 작성 내용이 올바르지 않습니다.")}
  if(!isProfileDraft(value)){localStorage.removeItem(key);throw new Error("저장된 작성 내용이 올바르지 않습니다.")}
  return value;
}
const {options,stepNames}=profileData;
type BrowseFilterKey="roles"|"ages"|"regions"|"occupations"|"mbti"|"height"|"weight"|"body"|"personality"|"job"|"industry"|"education"|"schools"|"relocation"|"income"|"worth"|"marriageHistory"|"hasChildren"|"existingChildrenCount"|"custody"|"marriageTiming"|"children"|"dualIncome"|"housing"|"religion"|"smoking"|"drinking";
type BrowseSortKey="emoji"|"recent"|"name";
type BrowseFilters=Record<BrowseFilterKey,string[]>;
type BrowseFilterGroup={key:BrowseFilterKey;label:string;options:string[]};
const uniqueBrowseOptions=(values:string[])=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ko"));
const sharedEmojiCount=(left:string[],right:string[])=>{const leftSet=new Set(left);return new Set(right.filter(emoji=>leftSet.has(emoji))).size};
const browseFilterOptions={
  roles:uniqueBrowseOptions(seedProfiles.map(profile=>profile.meta.split(" · ")[0]??"")),
  ages:uniqueBrowseOptions(seedProfiles.map(profile=>profile.meta.split(" · ")[1]??"")),
  regions:uniqueBrowseOptions(seedProfiles.map(profile=>profile.tags[2]??"")),
  occupations:uniqueBrowseOptions(seedProfiles.map(profile=>profile.tags[1]??"")),
  mbti:uniqueBrowseOptions(seedProfiles.map(profile=>profile.tags[0]??"")),
  height:options.height,weight:options.weight,body:options.body,personality:options.personality,
  job:options.job,industry:options.industry,education:options.education,
  schools:uniqueBrowseOptions(seedProfiles.flatMap(profile=>profile.attributes?.schools??[])),
  relocation:options.relocation,income:options.income,worth:options.worth,
  marriageHistory:options.marriageHistory,hasChildren:options.hasChildren,
  existingChildrenCount:options.existingChildrenCount,custody:options.custody,
  marriageTiming:options.marriageTiming,children:options.children,dualIncome:options.dualIncome,
  housing:options.housing,religion:options.religion,smoking:options.smoking,drinking:options.drinking,
};
const browseFilterGroups:BrowseFilterGroup[]=[
  {key:"roles",label:"상대 성별",options:browseFilterOptions.roles},
  {key:"ages",label:"연령대",options:browseFilterOptions.ages},
  {key:"regions",label:"지역",options:browseFilterOptions.regions},
  {key:"occupations",label:"직업·분야",options:browseFilterOptions.occupations},
  {key:"mbti",label:"MBTI",options:browseFilterOptions.mbti},
];
const browseAdvancedFilterGroups:BrowseFilterGroup[]=[
  {key:"height",label:"키",options:browseFilterOptions.height},
  {key:"weight",label:"체중",options:browseFilterOptions.weight},
  {key:"body",label:"체형",options:browseFilterOptions.body},
  {key:"personality",label:"성향",options:browseFilterOptions.personality},
  {key:"job",label:"직업 형태",options:browseFilterOptions.job},
  {key:"industry",label:"업종·분야",options:browseFilterOptions.industry},
  {key:"education",label:"학력",options:browseFilterOptions.education},
  {key:"schools",label:"학교",options:browseFilterOptions.schools},
  {key:"relocation",label:"지역 이동",options:browseFilterOptions.relocation},
  {key:"income",label:"연소득",options:browseFilterOptions.income},
  {key:"worth",label:"순자산",options:browseFilterOptions.worth},
  {key:"marriageHistory",label:"혼인 경험",options:browseFilterOptions.marriageHistory},
  {key:"hasChildren",label:"자녀 여부",options:browseFilterOptions.hasChildren},
  {key:"existingChildrenCount",label:"자녀 수",options:browseFilterOptions.existingChildrenCount},
  {key:"custody",label:"양육 상황",options:browseFilterOptions.custody},
  {key:"marriageTiming",label:"희망 결혼 시기",options:browseFilterOptions.marriageTiming},
  {key:"children",label:"희망 자녀 계획",options:browseFilterOptions.children},
  {key:"dualIncome",label:"맞벌이 계획",options:browseFilterOptions.dualIncome},
  {key:"housing",label:"주거 계획",options:browseFilterOptions.housing},
  {key:"religion",label:"종교",options:browseFilterOptions.religion},
  {key:"smoking",label:"흡연",options:browseFilterOptions.smoking},
  {key:"drinking",label:"음주",options:browseFilterOptions.drinking},
];
const emptyBrowseFilters=():BrowseFilters=>({
  roles:[],ages:[],regions:[],occupations:[],mbti:[],height:[],weight:[],body:[],personality:[],
  job:[],industry:[],education:[],schools:[],relocation:[],income:[],worth:[],marriageHistory:[],
  hasChildren:[],existingChildrenCount:[],custody:[],marriageTiming:[],children:[],dualIncome:[],
  housing:[],religion:[],smoking:[],drinking:[],
});
const browseFilterValues:Record<BrowseFilterKey,(profile:CatalogProfile)=>string[]>={
  roles:profile=>[profile.meta.split(" · ")[0]??""],
  ages:profile=>[profile.meta.split(" · ")[1]??""],
  regions:profile=>profile.attributes?.locations?.length?profile.attributes.locations:[profile.tags[2]??""],
  occupations:profile=>[...(profile.attributes?.job??[]),...(profile.attributes?.industry??[]),profile.tags[1]??""].filter(Boolean),
  mbti:profile=>[profile.tags[0]??""],
  height:profile=>profile.attributes?.height?[profile.attributes.height]:[],
  weight:profile=>profile.attributes?.weight?[profile.attributes.weight]:[],
  body:profile=>profile.attributes?.body?[profile.attributes.body]:[],
  personality:profile=>profile.attributes?.personality??[],
  job:profile=>profile.attributes?.job??[],
  industry:profile=>profile.attributes?.industry??[],
  education:profile=>profile.attributes?.education?[profile.attributes.education]:[],
  schools:profile=>profile.attributes?.schools??[],
  relocation:profile=>profile.attributes?.relocation?[profile.attributes.relocation]:[],
  income:profile=>profile.attributes?.income?[profile.attributes.income]:[],
  worth:profile=>profile.attributes?.worth?[profile.attributes.worth]:[],
  marriageHistory:profile=>profile.attributes?.marriageHistory?[normalizeMarriageHistory(profile.attributes.marriageHistory)]:[],
  hasChildren:profile=>profile.attributes?.hasChildren?[profile.attributes.hasChildren]:[],
  existingChildrenCount:profile=>profile.attributes?.existingChildrenCount?[profile.attributes.existingChildrenCount]:[],
  custody:profile=>profile.attributes?.custody?[profile.attributes.custody]:[],
  marriageTiming:profile=>profile.attributes?.marriageTiming?[profile.attributes.marriageTiming]:[],
  children:profile=>profile.attributes?.children?[profile.attributes.children]:[],
  dualIncome:profile=>profile.attributes?.dualIncome?[profile.attributes.dualIncome]:[],
  housing:profile=>profile.attributes?.housing?[profile.attributes.housing]:[],
  religion:profile=>profile.attributes?.religion?[profile.attributes.religion]:[],
  smoking:profile=>profile.attributes?.smoking?[profile.attributes.smoking]:[],
  drinking:profile=>profile.attributes?.drinking?[profile.attributes.drinking]:[],
};
const legacySeoulGyeonggiRegions=new Set(["서울 북부","서울 남부","서울 서부","서울 동부","경기 북부","경기 남부"]);
function normalizeProfileLocations(locations:string[]){
  const includesSeoulGyeonggi=locations.some(location=>location==="서울·경기"||legacySeoulGyeonggiRegions.has(location));
  const otherLocations=locations.filter(location=>location!=="서울·경기"&&!legacySeoulGyeonggiRegions.has(location));
  return includesSeoulGyeonggi?["서울·경기",...otherLocations]:otherLocations;
}
function normalizeProfileSelections(value:unknown){
  if(typeof value==="string")return value?[value]:[];
  return Array.isArray(value)?value.filter((job):job is string=>typeof job==="string").slice(0,2):[];
}
function normalizeProfileSchools(value:unknown){
  const schools=typeof value==="string"?[value]:Array.isArray(value)?value:[];
  return [...new Set(schools.filter((school):school is string=>typeof school==="string").map(school=>school.trim()).filter(Boolean))];
}
function profileStandout(profile:Profile){
  return profile.schools[0]||profile.industry[0]||profile.job[0]||profile.education;
}
type PreferenceField="relocation"|"custody"|"marriageTiming"|"children"|"dualIncome"|"housing"|"smoking";
const profilePreferenceAliases:Record<PreferenceField,Record<string,string>>={
  relocation:{
    "국내라면 가능해요":"조건에 따라 가능해요",
    "지역에 따라 가능":"조건에 따라 가능해요",
    "장거리 후 이동 가능":"조건에 따라 가능해요",
    "재택·직장 조건에 따라 가능":"조건에 따라 가능해요",
    "양가와 상의 후 가능":"조건에 따라 가능해요",
    "주말부부 후 협의":"조건에 따라 가능해요",
    "현재 지역 선호":"현재 지역을 선호해요",
  },
  custody:{},
  smoking:{},
  marriageTiming:{
    "1~2년 안에":"1~3년 안에",
    "2~3년 안에":"1~3년 안에",
    "3~5년 안에":"3년 이후",
    "좋은 인연이면 빠르게":"1년 이내",
    "좋은 인연이면 유연하게":"천천히 알아가고 싶어요",
    "충분히 알아간 뒤":"천천히 알아가고 싶어요",
    "아직 정하지 않았어요":"아직 모르겠어요",
  },
  children:{
    "3명":"3명 이상",
    "4명 이상":"3명 이상",
    "가능한 만큼":"배우자와 상의해요",
    "입양도 열려 있어요":"배우자와 상의해요",
    "배우자와 상의":"배우자와 상의해요",
    "건강과 상황에 따라":"배우자와 상의해요",
  },
  dualIncome:{
    "상황에 따라 조율":"상황에 따라 결정",
    "육아기에는 한쪽 휴직":"상황에 따라 결정",
    "교대로 육아 휴직":"상황에 따라 결정",
    "한쪽의 육아 집중도 가능":"상황에 따라 결정",
    "가사·육아 동등 분담":"상황에 따라 결정",
    "소득 비율에 따라 분담":"상황에 따라 결정",
    "외부 돌봄 적극 활용":"상황에 따라 결정",
  },
  housing:{
    "함께 새집 마련":"자가",
    "전세로 시작":"전세",
    "월세로 유연하게 시작":"월세",
    "한쪽의 집에서 시작":"배우자와 상의",
    "양가와 가까운 곳":"지역에 따라 결정",
    "직장과 가까운 곳":"지역에 따라 결정",
    "육아 환경 중심":"지역에 따라 결정",
    "도심 생활 선호":"지역에 따라 결정",
    "교외 생활 선호":"지역에 따라 결정",
    "귀촌·전원생활도 가능":"지역에 따라 결정",
    "해외 정착도 가능":"지역에 따라 결정",
    "지역에 맞춰 결정":"지역에 따라 결정",
  },
};
const uncertainProfilePreferences:Partial<Record<PreferenceField,Set<string>>>={
  relocation:new Set(["조건에 따라 가능해요","아직 모르겠어요"]),
  custody:new Set(["상대와 이야기하고 싶어요"]),
  smoking:new Set(["상대와 함께 금연 가능"]),
  marriageTiming:new Set(["천천히 알아가고 싶어요","아직 모르겠어요"]),
  children:new Set(["배우자와 상의해요","아직 모르겠어요"]),
  dualIncome:new Set(["상황에 따라 결정","배우자와 상의"]),
  housing:new Set(["지역에 따라 결정","배우자와 상의","아직 미정"]),
};
function normalizeProfilePreference(field:PreferenceField,value:string){
  const normalized=profilePreferenceAliases[field][value]??value;
  return uncertainProfilePreferences[field]?.has(normalized)?"":normalized;
}
function normalizeMarriageHistory(value:string){
  if(["재혼을 생각해요","혼인 경험이 있어요","혼인 경험이 있지만 자녀는 없어요"].includes(value))return "초혼이 아니에요";
  return value==="상대와 이야기하고 싶어요"?"":value;
}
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

function prepareCoverPhoto(file:File){return new Promise<string>(resolve=>{const reader=new FileReader();reader.onload=()=>{const source=String(reader.result);const image=new window.Image();image.onload=()=>{const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=360;const context=canvas.getContext("2d");if(!context){resolve(source);return}const scale=Math.max(canvas.width/image.width,canvas.height/image.height);const width=image.width*scale;const height=image.height*scale;context.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);resolve(canvas.toDataURL("image/jpeg",.72));};image.onerror=()=>resolve(source);image.src=source;};reader.onerror=()=>resolve("");reader.readAsDataURL(file);});}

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

function preparePhoto(file:File){return new Promise<string>((resolve)=>{const reader=new FileReader();reader.onload=()=>{const source=String(reader.result);const image=new window.Image();image.onload=()=>{const canvas=document.createElement("canvas");canvas.width=720;canvas.height=900;const context=canvas.getContext("2d");if(!context){resolve(source);return}const scale=Math.max(canvas.width/image.width,canvas.height/image.height);const width=image.width*scale;const height=image.height*scale;context.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);resolve(canvas.toDataURL("image/jpeg",.78));};image.onerror=()=>resolve("");image.src=source;};reader.onerror=()=>resolve("");reader.readAsDataURL(file);});}

function Choices({label,field,items,value,onSelect,multi=false,max=5}:{label:string;field:keyof Profile;items:string[];value:string|string[];onSelect:(field:keyof Profile,value:string,multi?:boolean,max?:number)=>void;multi?:boolean;max?:number}){
  return <fieldset><legend>{label}{multi&&<small>{(value as string[]).length}/{max}</small>}</legend><div className={styles.choices}>{items.map(item=><button type="button" className={(Array.isArray(value)?value.includes(item):value===item)?styles.selected:""} key={item} onClick={()=>onSelect(field,item,multi,max)}>{item}</button>)}</div></fieldset>;
}

const dashboardTabs=["profile","browse","saved","messages","stats"] as const;
type DashboardTab=typeof dashboardTabs[number];

export default function ProfilePage(){
  return <Suspense fallback={<div className={styles.loading}><BrandLogo/><p>내 프로필을 불러오고 있어요.</p></div>}><ProfileDashboard/></Suspense>;
}

function ProfileDashboard(){
  const router=useRouter();
  const searchParams=useSearchParams();
  const requestedTab=searchParams.get("tab");
  const dashboardTab=requestedTab==="interests"||requestedTab==="likes"?"saved":dashboardTabs.find(tab=>tab===requestedTab)??"profile";
  const interestView=searchParams.get("view")==="incoming"||requestedTab==="interests"||requestedTab==="likes"?"incoming":"saved";
  const requestedConversation=searchParams.get("conversation")??"";
  const initialConversationId=requestedConversation.length<=100?requestedConversation:"";
  const setDashboardTab=(tab:DashboardTab)=>{router.replace(tab==="profile"?"/profile":`/profile?tab=${tab}`,{scroll:false})};
  const [step,setStep]=useState(1); const [profile,setProfile]=useState<Profile>(initial); const [query,setQuery]=useState(""); const [schoolOpen,setSchoolOpen]=useState(false); const [error,setError]=useState(""); const [saved,setSaved]=useState(false); const [nicknameEdited,setNicknameEdited]=useState(false);
  const [loading,setLoading]=useState(true); const [hasSavedProfile,setHasSavedProfile]=useState(false); const [editing,setEditing]=useState(false); const [userId,setUserId]=useState(""); const [interests,setInterests]=useState<Interest[]>([]); const [matches,setMatches]=useState<MatchedProfile[]>([]); const [paymentOpen,setPaymentOpen]=useState(false);
  const [furthestStepIndex,setFurthestStepIndex]=useState(0);
  const [draftReady,setDraftReady]=useState(false); const [draftError,setDraftError]=useState("");
  const [membershipExpiresAt,setMembershipExpiresAt]=useState<string|null>(null);
  const [membershipActive,setMembershipActive]=useState(false);
  const [savedProfiles,setSavedProfiles]=useState<CatalogProfile[]>([]);
  const [receivedLikeCount,setReceivedLikeCount]=useState<number|null>(null);
  const [connectionsError,setConnectionsError]=useState("");
  const [connectionsLoading,setConnectionsLoading]=useState(true);
  const [browseSearch,setBrowseSearch]=useState("");
  const [browseSort,setBrowseSort]=useState<BrowseSortKey>("emoji");
  const [browseFilters,setBrowseFilters]=useState<BrowseFilters>(emptyBrowseFilters);
  const [memberBrowseState,setMemberBrowseState]=useState<{role:string;profiles:CatalogProfile[];error:string}>({role:"",profiles:[],error:""});
  const hasProfileProgress=Object.values(profile).some(value=>Array.isArray(value)?value.length>0:Boolean(value));
  const wizardSteps=stepNames.map((name,index)=>({id:index+1,name})).filter(item=>editing||item.id!==6);
  const currentStepIndex=wizardSteps.findIndex(item=>item.id===step);
  const currentStepNumber=currentStepIndex+1;
  const isFinalStep=currentStepIndex===wizardSteps.length-1;
  const stepProgress=Math.round(currentStepNumber/wizardSteps.length*100);
  const navigateToStep=(targetStep:number)=>{const targetIndex=wizardSteps.findIndex(item=>item.id===targetStep);if(targetIndex<0||targetIndex===currentStepIndex||(!editing&&targetIndex>furthestStepIndex))return;if(targetIndex>currentStepIndex&&!validate())return;setError("");setStep(targetStep);window.scrollTo({top:0,behavior:"smooth"})};
  const goToPreviousStep=()=>{if(currentStepIndex<=0)return;setError("");setStep(wizardSteps[currentStepIndex-1].id);window.scrollTo({top:0,behavior:"smooth"})};
  const addCoverPhoto=async(event:ChangeEvent<HTMLInputElement>)=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;const coverPhoto=await prepareCoverPhoto(file);if(!coverPhoto){setError("커버 사진을 읽지 못했습니다.");return}setError("");setSaved(false);setProfile(current=>({...current,coverPhoto,coverColor:"",coverStyle:""}))};
  useEffect(()=>{void (async()=>{try{
    const restoreProfileDraft=(key:string)=>{try{const draft=readProfileDraft(key);if(draft){setProfile({...initial,...withoutLegacyPlaceholder(draft.profile)});setStep(draft.step);setFurthestStepIndex(draft.furthestStepIndex);setNicknameEdited(draft.nicknameEdited)}}catch{setDraftError("저장된 작성 내용을 불러오지 못했습니다. 새로 작성해 주세요.")}finally{setDraftReady(true)}};
    const sessionResponse=await fetch("/api/auth/session",{cache:"no-store"});
    const sessionResult=await sessionResponse.json() as {user:{id:string}|null};
    if(!sessionResult.user){restoreProfileDraft(profileDraftStorageKey(""));setLoading(false);return}
    setUserId(sessionResult.user.id);
    const membershipResponse=await fetch("/api/payments",{cache:"no-store"});
    if(membershipResponse.ok){const membership=await membershipResponse.json() as {expiresAt:string|null;active:boolean};setMembershipExpiresAt(membership.active?membership.expiresAt:null);setMembershipActive(membership.active)}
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
    if(savedProfile){
      const {school:legacySchool,...savedProfileFields}=savedProfile as Profile&{school?:unknown};
      const locations=normalizeProfileLocations(savedProfile.locations?.length?savedProfile.locations:savedProfile.location?[savedProfile.location]:[]);
      const schools=normalizeProfileSchools(savedProfileFields.schools);
      const hydrated:Profile={...initial,...savedProfileFields,coverStyle:isProfileCoverStyle(savedProfile.coverStyle)?savedProfile.coverStyle:"",coverColor:isProfileCoverColor(savedProfile.coverColor)?savedProfile.coverColor:"",profileTheme:isProfileTheme(savedProfile.profileTheme)?savedProfile.profileTheme:"",schools:schools.length?schools:normalizeProfileSchools(legacySchool),locations,job:normalizeProfileSelections(savedProfile.job),industry:normalizeProfileSelections(savedProfile.industry),marriageHistory:normalizeMarriageHistory(savedProfile.marriageHistory??""),custody:normalizeProfilePreference("custody",savedProfile.custody??""),relocation:normalizeProfilePreference("relocation",savedProfile.relocation),marriageTiming:normalizeProfilePreference("marriageTiming",savedProfile.marriageTiming),children:normalizeProfilePreference("children",savedProfile.children),dualIncome:normalizeProfilePreference("dualIncome",savedProfile.dualIncome),housing:normalizeProfilePreference("housing",savedProfile.housing),smoking:normalizeProfilePreference("smoking",savedProfile.smoking),location:locations[0]??""};
      setProfile(withoutLegacyPlaceholder(hydrated));setHasSavedProfile(true);setDraftReady(true);
    }else restoreProfileDraft(profileDraftStorageKey(sessionResult.user.id));
    setLoading(false);
  }catch{setError("프로필을 불러오지 못했습니다.");setLoading(false)}})()},[]);
  useEffect(()=>{
    if(!draftReady||loading||hasSavedProfile||editing||!hasProfileProgress)return;
    const timeout=window.setTimeout(()=>{
      try{
        localStorage.setItem(profileDraftStorageKey(userId),JSON.stringify({version:1,profile,step,furthestStepIndex,nicknameEdited} satisfies ProfileDraft));
        setDraftError("");
      }catch{
        setDraftError("작성 내용을 이 브라우저에 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.");
      }
    },250);
    return()=>window.clearTimeout(timeout);
  },[draftReady,loading,hasSavedProfile,editing,hasProfileProgress,userId,profile,step,furthestStepIndex,nicknameEdited]);
  useEffect(()=>{
    if(loading||!hasSavedProfile||!membershipActive)return;
    let active=true;
    void fetch("/api/profiles",{cache:"no-store"})
      .then(async response=>{
        const result=await response.json() as {profiles?:CatalogProfile[];error?:string};
        if(!response.ok||!Array.isArray(result.profiles))throw new Error(result.error??"프로필을 불러오지 못했습니다.");
        if(active)setMemberBrowseState({role:profile.role,profiles:result.profiles,error:""});
      })
      .catch((requestError:unknown)=>{
        if(!active)return;
        console.error("Could not load profiles for browsing",requestError);
        setMemberBrowseState({role:profile.role,profiles:[],error:requestError instanceof Error?requestError.message:"프로필을 불러오지 못했습니다."});
      })
      ;
    return()=>{active=false};
  },[loading,hasSavedProfile,membershipActive,profile.role]);
  useEffect(()=>{
    if(loading||!hasSavedProfile)return;
    let controller:AbortController;
    const loadConnections=async()=>{
      controller?.abort();
      controller=new AbortController();
      const signal=controller.signal;
      try{
        const response=await fetch("/api/interests",{cache:"no-store",signal});
        const result=await response.json() as {interests:Interest[];matches:MatchedProfile[];savedProfiles:CatalogProfile[];error?:string};
        if(!response.ok||!Array.isArray(result.savedProfiles))throw new Error(result.error??"관심 인연을 불러오지 못했습니다.");
        if(signal.aborted)return;
        setInterests(result.interests);setMatches(normalizeMatches(result.matches));setSavedProfiles(result.savedProfiles);setConnectionsError("");
      }catch(requestError){
        if(signal.aborted)return;
        console.error("Could not load profile connections",requestError);
        setConnectionsError(requestError instanceof Error?requestError.message:"관심 인연을 불러오지 못했습니다.");
      }finally{if(!signal.aborted)setConnectionsLoading(false)}
    };
    void loadConnections();
    const onSaved=()=>{void loadConnections()};
    window.addEventListener("na-ui-gyeol:profile-saved",onSaved);
    return()=>{controller?.abort();window.removeEventListener("na-ui-gyeol:profile-saved",onSaved)};
  },[loading,hasSavedProfile,membershipActive,dashboardTab]);
  const newInterestCount=interests.filter(item=>item.status==="new").length;
  const openMessages=()=>{if(!membershipActive){setPaymentOpen(true);return}setDashboardTab("messages")};
  const oppositeRole=profile.role==="예비 신랑"?"예비 신부":profile.role==="예비 신부"?"예비 신랑":"";
  const memberBrowseProfiles=memberBrowseState.role===profile.role?memberBrowseState.profiles:[];
  const browseProfilesError=memberBrowseState.role===profile.role?memberBrowseState.error:"";
  const browseProfilesLoading=membershipActive&&Boolean(profile.role)&&memberBrowseState.role!==profile.role;
  const browseProfiles=membershipActive?memberBrowseProfiles:seedProfiles;
  const activeBrowseFilterOptions={
    ...browseFilterOptions,
    roles:oppositeRole?[oppositeRole]:[],
    ages:uniqueBrowseOptions([...browseFilterOptions.ages,...browseProfiles.map(match=>match.meta.split(" · ")[1]??"")]),
    regions:uniqueBrowseOptions([...browseFilterOptions.regions,...browseProfiles.flatMap(match=>match.attributes?.locations?.length?match.attributes.locations:[match.tags[2]??""])]),
    occupations:uniqueBrowseOptions([...browseFilterOptions.occupations,...browseProfiles.flatMap(match=>[...(match.attributes?.job??[]),...(match.attributes?.industry??[]),match.tags[1]??""])]),
    mbti:uniqueBrowseOptions([...browseFilterOptions.mbti,...browseProfiles.map(match=>match.tags[0]??"")]),
    schools:uniqueBrowseOptions([...browseFilterOptions.schools,...browseProfiles.flatMap(match=>match.attributes?.schools??[])]),
  };
  const activeBrowseFilterGroups=browseFilterGroups.map(group=>({...group,options:activeBrowseFilterOptions[group.key]}));
  const activeAdvancedFilterGroups=browseAdvancedFilterGroups.map(group=>({...group,options:activeBrowseFilterOptions[group.key]}));
  const activeAllBrowseFilterGroups=[...activeBrowseFilterGroups,...activeAdvancedFilterGroups];
  const searchTerm=browseSearch.trim().toLocaleLowerCase("ko-KR");
  const filteredBrowseProfiles=browseProfiles.filter(match=>{
    if(!oppositeRole||!match.meta.startsWith(oppositeRole))return false;
    const attributeValues=Object.values(match.attributes??{}).flatMap(value=>Array.isArray(value)?value:typeof value==="string"?[value]:[]);
    const searchableText=[match.name,match.meta,match.bio,...match.tags,...attributeValues].join(" ").toLocaleLowerCase("ko-KR");
    return (!searchTerm||searchableText.includes(searchTerm))
      &&activeAllBrowseFilterGroups.every(({key})=>{
        const selected=browseFilters[key];
        return !selected.length||selected.some(value=>browseFilterValues[key](match).includes(value));
      });
  });
  const sortedBrowseProfiles=[...filteredBrowseProfiles].sort((left,right)=>{
    const recentDifference=(Date.parse(right.registeredAt)||0)-(Date.parse(left.registeredAt)||0);
    if(browseSort==="recent")return recentDifference||left.name.localeCompare(right.name,"ko");
    if(browseSort==="name")return left.name.localeCompare(right.name,"ko")||recentDifference;
    return sharedEmojiCount(profile.emojis,right.emojis)-sharedEmojiCount(profile.emojis,left.emojis)
      ||recentDifference
      ||left.name.localeCompare(right.name,"ko");
  });
  const activeAdvancedFilterCount=activeAdvancedFilterGroups.reduce((count,{key})=>count+browseFilters[key].length,0);
  const resetBrowseFilters=()=>{setBrowseSearch("");setBrowseFilters(emptyBrowseFilters())};
  const renderBrowseFilterGroup=({key,label,options:groupOptions}:BrowseFilterGroup)=><fieldset className={styles.browseFilterGroup} key={key}><legend>{label}</legend><div className={styles.browseFilterOptions}>{groupOptions.map(option=><label key={option}><input type="checkbox" checked={key==="roles"||browseFilters[key].includes(option)} disabled={key==="roles"} onChange={()=>setBrowseFilters(current=>({...current,[key]:current[key].includes(option)?current[key].filter(value=>value!==option):[...current[key],option]}))}/><span>{key==="roles"?`${option}만 표시`:option}</span></label>)}</div></fieldset>;
  const select=(field:keyof Profile,value:string,multi=false,max=5)=>{
    setError("");
    if(field==="education"&&!hasCollegeEducation(value)){setQuery("");setSchoolOpen(false)}
    setProfile(current=>{
      if(!multi)return{
        ...current,
        [field]:value,
        ...(field==="education"&&!hasCollegeEducation(value)?{schools:[]}:{}),
        ...(field==="hasChildren"&&value==="없어요"?{existingChildrenCount:"",custody:""}:{}),
      };
      const list=current[field] as string[];
      const updated=list.includes(value)?list.filter(item=>item!==value):list.length<max?[...list,value]:list;
      return{...current,[field]:updated,...(field==="locations"?{location:updated[0]??""}:{})};
    });
  };
  const selectEmoji=(emoji:string)=>{setError("");setSaved(false);setProfile(current=>({
    ...current,
    emojis:current.emojis.includes(emoji)?current.emojis.filter(item=>item!==emoji):current.emojis.length<5?[...current.emojis,emoji]:[...current.emojis.slice(1),emoji],
  }));};
  const suggestions=query.length>1?schools.filter(name=>query.toLowerCase().split(" ").every(token=>name.toLowerCase().includes(token))).slice(0,10):[];
  const addSchool=(value=query)=>{const schoolName=value.trim();if(!schoolName)return;setError("");setSaved(false);setProfile(current=>current.schools.includes(schoolName)?current:{...current,schools:[...current.schools,schoolName]});setQuery("");setSchoolOpen(false);};
  const removeSchool=(schoolName:string)=>{setError("");setSaved(false);setProfile(current=>({...current,schools:current.schools.filter(school=>school!==schoolName)}));};
  const addPrimaryPhoto=async(event:ChangeEvent<HTMLInputElement>)=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;const photo=await preparePhoto(file);if(!photo){setError("프로필 사진을 읽지 못했습니다.");return}setError("");setSaved(false);setProfile(current=>({...current,photos:[photo,...current.photos.slice(1,3)]}))};
  const addPhotos=async(event:ChangeEvent<HTMLInputElement>)=>{const files=[...event.target.files??[]].slice(0,3-profile.photos.length);event.target.value="";if(!files.length)return;const results=await Promise.all(files.map(preparePhoto));const photos=results.filter(Boolean);setProfile(current=>({...current,photos:[...current.photos,...photos].slice(0,3)}));setSaved(false);if(photos.length!==results.length)setError("일부 사진을 읽지 못했습니다. 다시 선택해 주세요.");else setError("");};
  const movePhoto=(index:number,direction:-1|1)=>{setProfile(current=>{const nextIndex=index+direction;if(nextIndex<0||nextIndex>=current.photos.length)return current;const photos=[...current.photos];[photos[index],photos[nextIndex]]=[photos[nextIndex],photos[index]];return{...current,photos}});setError("");setSaved(false)};
  const validate=(stepToValidate=step)=>{const required=stepToValidate===1?[profile.role,profile.age,profile.height,profile.weight,profile.body]:stepToValidate===2?[profile.locations.length,profile.relocation,profile.job.length,profile.industry.length,profile.education,profile.income,profile.worth]:stepToValidate===3?[profile.marriageHistory,profile.hasChildren,...(profile.hasChildren==="있어요"?[profile.existingChildrenCount,profile.custody]:[]),profile.marriageTiming,profile.children,profile.dualIncome,profile.housing,profile.religion,profile.smoking,profile.drinking]:stepToValidate===4?[profile.personality.length,profile.mbti]:stepToValidate===5?[profile.nickname.trim(),profile.emojis.length===5]:[];if(required.some(value=>!value)){setError(stepToValidate===5&&profile.emojis.length!==5?"이모지를 정확히 5개 선택해 주세요.":"모든 필수 항목을 선택해 주세요.");return false}if(stepToValidate===5&&!/^[가-힣]+ [가-힣]+$/.test(profile.nickname.trim().replace(/\s+/g," "))){setError("닉네임은 한글 두 단어로 입력해 주세요.");return false}setError("");return true;};
  const next=async()=>{if(!validate())return;if(!isFinalStep){if(step===4)setProfile(current=>{const recommendedEmojis=recommendEmojis(current);const recommendedProfile={...current,emojis:recommendedEmojis};return{...recommendedProfile,nickname:nicknameEdited?current.nickname:suggestUniqueNickname(recommendedProfile,current.nickname)}});setFurthestStepIndex(current=>Math.max(current,currentStepIndex+1));setStep(wizardSteps[currentStepIndex+1].id);window.scrollTo({top:0,behavior:"smooth"});return}try{const invalidStep=wizardSteps.find(item=>!validate(item.id));if(invalidStep){setStep(invalidStep.id);return}const nickname=profile.nickname.trim().replace(/\s+/g," ");const savedProfile={...profile,nickname};const response=await fetch("/api/profile",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(savedProfile)});if(response.status===401){localStorage.setItem(pendingProfileKey,JSON.stringify(savedProfile));void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"profile_submit",source:"guest",path:"/profile"}),keepalive:true});setProfile(savedProfile);setError("");setSaved(true);router.push("/signup?profile=review");return}const result=await response.json() as {error?:string};if(!response.ok){setError(result.error??"프로필을 저장하지 못했습니다.");return}void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event:"profile_submit",source:editing?"edit":"authenticated",path:"/profile"}),keepalive:true});setProfile(savedProfile);setError("");setSaved(true);setHasSavedProfile(true);setEditing(false);setDashboardTab("profile");window.scrollTo({top:0,behavior:"smooth"});}catch{setError("프로필을 저장하지 못했습니다. 네트워크 연결을 확인해 주세요.");}};
  const updateInterest=async(id:string,status:"accepted"|"declined")=>{const response=await fetch("/api/interests",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id,status})});if(!response.ok)return;const refreshed=await fetch("/api/interests",{cache:"no-store"});if(refreshed.ok){const result=await refreshed.json() as {interests:Interest[];matches:MatchedProfile[];savedProfiles:CatalogProfile[]};setInterests(result.interests);setMatches(normalizeMatches(result.matches));setSavedProfiles(result.savedProfiles);}};
  const recordPaymentAttempt=(plan:MembershipPlan,price:number)=>{const telemetry={event:"payment_attempt",plan,price,source:"profile_card",timestamp:new Date().toISOString()};try{const previous=JSON.parse(localStorage.getItem("na-ui-gyeol-telemetry")??"[]") as unknown[];localStorage.setItem("na-ui-gyeol-telemetry",JSON.stringify([...previous,telemetry].slice(-50)));}catch{localStorage.setItem("na-ui-gyeol-telemetry",JSON.stringify([telemetry]));}void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(telemetry),keepalive:true}).catch(()=>undefined);};
  if(loading)return <div className={styles.loading}><BrandLogo/><p>내 프로필을 불러오고 있어요.</p></div>;
  if(hasSavedProfile&&!editing)return <div className={styles.dashboard}>
    <header><BrandLogo/><form action="/api/auth/logout" method="post"><button>로그아웃</button></form></header>
    {membershipExpiresAt&&<p className={styles.membershipStatus}>멤버십 이용 중 · {new Date(membershipExpiresAt).toLocaleDateString("ko-KR")}까지</p>}
    <main>
      <section className={styles.dashboardHero}>
        <ProfileCover className={styles.profileHeroCover} styleId={profile.coverStyle||undefined} photo={profile.coverPhoto} color={profile.coverColor||undefined}/>
        <p>내 프로필 관리</p>
        <h1>{profile.nickname}</h1>
        <span><GenderIcon role={profile.role}/>{[profile.age,...profile.locations].filter(Boolean).join(" · ")}</span>
        <button type="button" className={styles.coverEditButton} aria-label="커버 변경" title="커버 변경" onClick={()=>{setEditing(true);setStep(7);setSaved(false)}}><Pencil size={18} aria-hidden="true"/></button>
        <div role="tablist" aria-label="내 프로필 메뉴" onKeyDown={event=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
          const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
          const current=tabs.findIndex(tab=>tab===event.target);
          if(current<0)return;
          event.preventDefault();
          const index=event.key==="Home"?0:event.key==="End"?tabs.length-1:(current+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
          tabs[index].focus();tabs[index].click();
        }}>
          <button role="tab" aria-selected={dashboardTab==="profile"} aria-controls="profile-dashboard-panel" className={dashboardTab==="profile"?styles.dashboardActive:""} onClick={()=>setDashboardTab("profile")}>내 프로필</button>
          <button role="tab" aria-selected={dashboardTab==="browse"} aria-controls="profile-dashboard-panel" className={dashboardTab==="browse"?styles.dashboardActive:""} onClick={()=>setDashboardTab("browse")}>인연 둘러보기</button>
          <button role="tab" aria-selected={dashboardTab==="saved"} aria-controls="profile-dashboard-panel" className={dashboardTab==="saved"?styles.dashboardActive:""} onClick={()=>setDashboardTab("saved")}>관심 인연 <b>{savedProfiles.length+newInterestCount+(membershipActive?receivedLikeCount??0:0)}</b></button>
          <button role="tab" aria-selected={dashboardTab==="messages"} aria-controls="profile-dashboard-panel" className={dashboardTab==="messages"?styles.dashboardActive:""} onClick={openMessages}>메시지 {membershipActive&&<b>{matches.length}</b>}</button>
          <button role="tab" aria-selected={dashboardTab==="stats"} aria-controls="profile-dashboard-panel" className={dashboardTab==="stats"?styles.dashboardActive:""} onClick={()=>setDashboardTab("stats")}>통계</button>
        </div>
      </section>
      <div id="profile-dashboard-panel" role="tabpanel" aria-label={dashboardTab==="messages"?"메시지":dashboardTab==="saved"?"관심 인연":"내 프로필 메뉴 내용"}>
      <div hidden={dashboardTab==="stats"}>
      {dashboardTab==="profile"?<section className={`${styles.dashboardContent} ${styles.myProfileLayout}`}><div className={styles.myCardColumn}><span>MY PROFILE CARD</span><Link href={`/profiles/${userId}`} className={styles.profileCardLink} aria-label={`내 프로필 상세 보기: ${profile.nickname}`}><ProfileCard name={profile.nickname} meta={[profile.role,profile.age].filter(Boolean).join(" · ")} standout={profileStandout(profile)} image={profile.photos[0]} emojis={profile.emojis} bio={profile.bio} tags={[...profile.personality,profile.mbti]} location={profile.locations.join(" · ")} marriage={[profile.marriageHistory,profile.marriageTiming].filter(Boolean).join(" · ")} profileTheme={profile.profileTheme} compact/></Link></div><div className={styles.detailGrid} data-profile-theme={profile.profileTheme||undefined}>{[
        ["기본 정보",[profile.age,profile.height,profile.body].filter(Boolean).join(" · ")],["생활 기반",[...profile.locations,profile.relocation,...profile.job,...profile.industry].filter(Boolean).join(" · ")],["학력",[profile.education,...profile.schools].filter(Boolean).join(" · ")],["경제",[profile.income,profile.worth].filter(Boolean).join(" · ")],["결혼·자녀",[profile.marriageHistory,profile.hasChildren,profile.existingChildrenCount,profile.custody,profile.marriageTiming,profile.children].filter(Boolean).join(" · ")],["가정 계획",[profile.dualIncome,profile.housing].filter(Boolean).join(" · ")],["가치와 생활",[profile.religion,profile.smoking,profile.drinking].filter(Boolean).join(" · ")],["성향",[...profile.personality,profile.mbti].filter(Boolean).join(" · ")],
      ].map(([label,value])=><div key={label}><span>{label}</span><strong>{label==="기본 정보"?<><GenderIcon role={profile.role}/>{value}</>:value}</strong></div>)}</div></section>
      :dashboardTab==="messages"?<section className={styles.dashboardContent}>
        {membershipActive?<MessageCenter key={initialConversationId} userId={userId} initialConversationId={initialConversationId} embedded/>:<div className={styles.emptyInterests}><b>멤버십 회원 전용 메시지</b><p>서로 마음이 닿은 인연과 대화를 이어가려면 멤버십이 필요해요.</p><button type="button" onClick={()=>setPaymentOpen(true)}>멤버십 확인하기</button></div>}
      </section>
      :dashboardTab==="saved"?<section className={`${styles.dashboardContent} ${styles.interestLayout}`}>
        <nav className={styles.interestNav} aria-label="관심 인연 메뉴">
          <p>관심 인연</p>
          <Link href="/profile?tab=saved" scroll={false} aria-current={interestView==="saved"?"page":undefined}>저장한 인연 <span>{savedProfiles.length}</span></Link>
          <Link href="/profile?tab=saved&view=incoming" scroll={false} aria-current={interestView==="incoming"?"page":undefined}>받은 관심 <span>{interests.length+(membershipActive?receivedLikeCount??0:0)}</span></Link>
        </nav>
        <div className={styles.interestContent}>
        {connectionsError&&<p role="alert">{connectionsError}</p>}
        <section hidden={interestView!=="saved"} aria-label="저장한 인연">
        <div className={styles.interestHeading}><div><p>SAVED PROFILES</p><h2>내가 저장한 관심 인연</h2></div><span>{savedProfiles.length}명</span></div>
        {connectionsLoading?<p role="status">관심 인연을 불러오고 있어요.</p>:!membershipActive?<div className={styles.emptyInterests}><b>프로필 저장은 멤버십 회원 전용이에요</b><p>받은 관심 메뉴에서 확인하고 답변할 수 있어요.</p><button type="button" onClick={()=>setPaymentOpen(true)}>멤버십 확인하기</button></div>:savedProfiles.length?<div className={styles.unifiedCardGrid}>{savedProfiles.map(match=><ProfileCard key={match.id} name={match.name} meta={match.meta} image={match.image} emojis={match.emojis} bio={match.bio} tags={match.tags} location={match.tags[2]} href={`/profiles/${match.id}`} profileId={match.id}/>)}</div>:!connectionsError&&<div className={styles.emptyInterests}><b>아직 저장한 인연이 없어요</b><p>마음에 드는 프로필의 하트를 눌러 저장하면 여기에서 다시 볼 수 있어요. 다시 누르면 저장을 취소할 수 있어요.</p></div>}
        </section>
        <section hidden={interestView!=="incoming"} aria-label="받은 관심">
        <div className={styles.interestHeading}><div><p>INCOMING INTEREST</p><h2>받은 관심</h2></div><span>받은 관심 {interests.length+(membershipActive?receivedLikeCount??0:0)}개</span></div>
        {membershipActive&&<ReceivedLikes embedded onCountChange={setReceivedLikeCount}/>}
        {connectionsLoading&&<p role="status">받은 관심을 불러오고 있어요.</p>}
        {!connectionsLoading&&(interests.length?<div className={styles.interestList}>{interests.map(item=><article key={item.id}><div><span>{item.sender_name.slice(0,1)}</span></div><section><small>{new Date(item.created_at).toLocaleDateString("ko-KR")}</small><h3>{membershipActive?<Link href={`/profiles/${item.sender_user_id}`}>{item.sender_name}</Link>:item.sender_name}</h3><p><GenderIcon role={item.sender_role}/>{item.sender_age}</p><blockquote>{item.message||"프로필이 마음에 들어 관심을 보냈어요."}</blockquote></section><aside>{item.status==="new"?<><button onClick={()=>void updateInterest(item.id,"accepted")}>관심 수락</button><button onClick={()=>void updateInterest(item.id,"declined")}>정중히 거절</button></>:<b>{item.status==="accepted"?"서로 알아보기로 했어요":"답변 완료"}</b>}</aside></article>)}</div>:!connectionsError&&(!membershipActive||receivedLikeCount===0)&&<div className={styles.emptyInterests}><b>아직 도착한 관심이 없어요</b><p>프로필을 풍성하게 채우면 나와 맞는 인연이 발견하기 쉬워집니다.</p></div>)}
        </section>
        </div>
      </section>
      :<section className={styles.dashboardContent}>
        <div className={styles.browseHeading}><div><p>CURATED MATCH POOL</p><h2>새로운 인연 둘러보기</h2></div><span>{membershipActive?"하트를 눌러 관심 인연에 저장하세요.":"상세 프로필과 저장은 멤버십 회원만 이용할 수 있어요."}</span></div>
        <div className={styles.browseLayout}>
          <aside className={styles.browseSidebar} aria-label="프로필 필터">
            <header><h3>상세 필터</h3><button type="button" onClick={resetBrowseFilters}>초기화</button></header>
            <label className={styles.browseSearch}><span>이름·프로필 검색</span><input type="search" value={browseSearch} onChange={event=>setBrowseSearch(event.target.value)} placeholder="이름, 관심사, 소개 검색"/></label>
            {activeBrowseFilterGroups.map(renderBrowseFilterGroup)}
            <details className={styles.browseAdvancedFilters}>
              <summary>상세 조건 더 보기{activeAdvancedFilterCount>0&&<span>선택 {activeAdvancedFilterCount}</span>}</summary>
              <div>{activeAdvancedFilterGroups.map(renderBrowseFilterGroup)}</div>
            </details>
          </aside>
          <div className={styles.browseResults}>
            <div className={styles.browseResultSummary}>
              <strong>프로필 {sortedBrowseProfiles.length}명</strong>
              <label className={styles.browseSort}><span>정렬 기준</span><select value={browseSort} onChange={event=>setBrowseSort(event.target.value as BrowseSortKey)}><option value="emoji">이모지 일치순</option><option value="recent">최근 등록순</option><option value="name">이름순</option></select></label>
            </div>
            {browseProfilesLoading?<div className={styles.browseEmpty}><b>프로필을 불러오고 있어요.</b></div>
              :browseProfilesError?<div className={styles.browseEmpty} role="alert"><b>프로필을 불러오지 못했어요.</b><p>{browseProfilesError}</p></div>
              :!oppositeRole?<div className={styles.browseEmpty}><b>내 프로필에서 성별 정보를 확인해 주세요.</b><p>상대 성별을 기준으로 인연을 보여드릴게요.</p></div>
              :sortedBrowseProfiles.length?<div className={styles.unifiedCardGrid}>{sortedBrowseProfiles.map(match=><ProfileCard key={match.id} name={match.name} meta={match.meta} image={match.image} emojis={match.emojis} bio={match.bio} tags={match.tags} location={match.tags[2]} locked={!membershipActive} href={membershipActive&&match.id?`/profiles/${match.id}`:undefined} profileId={membershipActive?match.id:undefined} onAction={membershipActive?undefined:()=>setPaymentOpen(true)}/>)}</div>
              :<div className={styles.browseEmpty}><b>조건에 맞는 프로필이 없어요</b><p>필터를 조정하거나 초기화해 보세요.</p></div>}
          </div>
        </div>
      </section>}
      </div>
      {dashboardTab==="stats"&&<ProfileStatsPanel photos={profile.photos}/>}
      </div>
    </main>
    <PaymentModal open={paymentOpen} mode="membership" onClose={()=>setPaymentOpen(false)} onMembershipAttempt={recordPaymentAttempt}/>
  </div>;
  return <div className={styles.page}>
    <header className={styles.header}><BrandLogo/><Link href="/">홈으로</Link></header>
    <main className={`${styles.layout} ${step===7?styles.layoutPhotoManagement:""}`}>
      <aside className={styles.steps}>
        <div className={styles.stepsIntro}>
          <p>프로필 등록</p>
          <h1>프로필 작성</h1>
          <span>필수 정보부터 차근히 입력하고, 사진과 커버는 마지막에 설정해요.</span>
        </div>
        <nav aria-label="프로필 작성 단계">
          <ol className={styles.stepList}>
            {wizardSteps.map(({id,name},index)=><li key={id} className={step===id?styles.active:""} aria-current={step===id?"step":undefined}><button type="button" disabled={index===currentStepIndex||(!editing&&index>furthestStepIndex)} onClick={()=>navigateToStep(id)} title={!editing&&index>furthestStepIndex?"이전 단계를 먼저 완료해 주세요":undefined}><span>{index<currentStepIndex?"✓":String(index+1).padStart(2,"0")}</span><span>{name}</span></button></li>)}
          </ol>
        </nav>
      </aside>
      <section className={styles.form}><div className={styles.progress}><span>{currentStepNumber} / {wizardSteps.length}</span><i><b style={{width:`${stepProgress}%`}}/></i><span>{stepProgress}%</span></div><p className={styles.privacyNotice}><LockKeyhole aria-hidden="true"/> 프로필은 익명으로 등록돼요. 사진과 상세 정보는 유료 멤버십 회원에게만 공개되며, 결제 전에는 열람할 수 없습니다.</p>
        {draftError&&<p className={styles.error} role="alert">{draftError}</p>}
        {step===1&&<>
          <div className={styles.heading}><span>01</span><div><h2>기본 정보를 알려주세요</h2><p>정확한 수치 대신 편안한 범위로 선택해요.</p></div></div>
          <Choices label="나는 누구인가요?" field="role" items={options.role} value={profile.role} onSelect={select}/>
          {!profile.photos.length&&<div className={styles.photoPrompt}><p>내 사진을 올려 나만의 매력을 보여주세요.</p><label className={styles.coverUpload}><input type="file" accept="image/*" aria-label="내 프로필 사진 업로드" onChange={addPrimaryPhoto}/><span>내 사진 올리기</span></label></div>}
          <Choices label="나이대" field="age" items={options.age} value={profile.age} onSelect={select}/>
          <Choices label="키" field="height" items={options.height} value={profile.height} onSelect={select}/>
          <Choices label="몸무게" field="weight" items={options.weight} value={profile.weight} onSelect={select}/>
          <Choices label="체형" field="body" items={options.body} value={profile.body} onSelect={select}/>
        </>}
        {step===2&&<>
          <div className={styles.heading}><span>02</span><div><h2>함께할 생활의 기반</h2><p>거리와 일상 조건을 미리 솔직하게 나눠요.</p></div></div>
          <Choices label="생활·이동을 고려하는 지역 · 최대 3곳" field="locations" items={options.location} value={profile.locations} onSelect={select} multi max={3}/>
          <Choices label="결혼을 위한 지역 이동" field="relocation" items={options.relocation} value={profile.relocation} onSelect={select}/>
          <Choices label="직업 형태 · 최대 2개" field="job" items={options.job} value={profile.job} onSelect={select} multi max={2}/>
          <Choices label="업종·분야 · 최대 2개" field="industry" items={options.industry} value={profile.industry} onSelect={select} multi max={2}/>
          <Choices label="최종 학력" field="education" items={options.education} value={profile.education} onSelect={select}/>
          {hasCollegeEducation(profile.education)&&<fieldset><legend>대학교 <small>선택 · 여러 곳 추가 가능</small></legend>{profile.schools.length>0&&<div className={styles.selectedSchools}>{profile.schools.map(school=><span key={school}>{school}<button type="button" aria-label={`${school} 삭제`} onClick={()=>removeSchool(school)}>×</button></span>)}</div>}<div className={styles.schoolSearch}><input value={query} placeholder="학교명을 한글로 검색" onFocus={()=>setSchoolOpen(true)} onChange={event=>{setQuery(event.target.value);setSchoolOpen(true)}} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();addSchool()}}}/><button type="button" disabled={!query.trim()} onClick={()=>addSchool()}>추가</button>{schoolOpen&&suggestions.length>0&&<div>{suggestions.map(name=><button type="button" key={name} onClick={()=>addSchool(name)}>{name}</button>)}</div>}</div></fieldset>}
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
        </>}
        {step===5&&<>
          <div className={styles.heading}><span>{String(currentStepNumber).padStart(2,"0")}</span><div><h2>닉네임과 소개를 정해요</h2><p>프로필에 보여줄 닉네임, 짧은 소개와 이모지를 설정해요.</p></div></div>
          <fieldset><legend>익명 프로필 닉네임 <small>{profile.nickname.length}/16</small></legend><div className={enhancements.nicknameRow}><input className={enhancements.nicknameInput} maxLength={16} value={profile.nickname} onChange={event=>{setError("");setSaved(false);setNicknameEdited(true);setProfile(current=>({...current,nickname:event.target.value}))}} aria-label="익명 프로필 닉네임"/><button type="button" onClick={()=>{setNicknameEdited(false);setProfile(current=>({...current,nickname:suggestUniqueNickname(current,current.nickname)}))}}>새 이름 추천</button></div><p className={enhancements.nicknameNote}>모든 답변의 성향·생활·가치 점수를 반영해 아직 사용하지 않은 이름을 추천해요.</p></fieldset>
          <fieldset><legend>짧은 소개 <small>{profile.bio.length}/180</small></legend><textarea maxLength={180} value={profile.bio} onChange={event=>{setError("");setSaved(false);setProfile(current=>({...current,bio:event.target.value}))}} placeholder="함께 만들고 싶은 일상을 짧게 들려주세요."/></fieldset>
          <fieldset><legend>나를 닮은 이모지 5개 <small>{profile.emojis.length}/5 · 미리 골라두었어요</small></legend><div className={enhancements.selectedEmojis} aria-live="polite" aria-label="선택한 이모지">{Array.from({length:5},(_,index)=>profile.emojis[index]?<button type="button" aria-label={`${profile.emojis[index]} 선택 해제`} onClick={()=>selectEmoji(profile.emojis[index])} key={profile.emojis[index]}>{profile.emojis[index]}<small>×</small></button>:<span aria-label="빈 이모지 자리" key={`empty-${index}`}>＋</span>)}</div><div className={styles.emojiGrid}>{emojis.map(emoji=><button type="button" aria-pressed={profile.emojis.includes(emoji)} className={profile.emojis.includes(emoji)?styles.selected:""} key={emoji} onClick={()=>selectEmoji(emoji)}>{emoji}</button>)}</div></fieldset>
          {saved&&<p className={styles.saved}>프로필을 안전하게 저장했습니다.</p>}
        </>}
        {step===6&&<>
          <div className={styles.heading}><span>06</span><div><h2>프로필 카드 스타일을 선택해요</h2><p>커버와 별개로 카드 배경을 꾸밀 수 있어요. 설정은 선택 사항입니다.</p></div></div>
          <fieldset className={styles.profileThemeFieldset}>
            <legend>프로필 카드 스타일 <small>선택 사항</small></legend>
            <p className={styles.coverNote}>커버와 별개로 프로필 카드의 배경 색상을 선택할 수 있어요.</p>
            <div className={styles.profileThemeChoices}>
              <button type="button" className={`${styles.profileThemeChoice} ${!profile.profileTheme?styles.coverSelected:""}`} aria-pressed={!profile.profileTheme} onClick={()=>{setProfile(current=>({...current,profileTheme:""}));setSaved(false)}}><span className={styles.profileThemeSwatch}/><span>기본</span></button>
              {profileThemes.map(theme=><button type="button" key={theme.id} className={`${styles.profileThemeChoice} ${profile.profileTheme===theme.id?styles.coverSelected:""}`} aria-pressed={profile.profileTheme===theme.id} onClick={()=>{setProfile(current=>({...current,profileTheme:theme.id}));setSaved(false)}}><span className={styles.profileThemeSwatch} style={{backgroundColor:theme.surface,borderColor:theme.accent}}/><span>{theme.label}</span></button>)}
            </div>
          </fieldset>
        </>}
        {step===7&&<>
          <div className={styles.heading}><span>{String(currentStepNumber).padStart(2,"0")}</span><div><h2>사진과 커버를 관리해요</h2><p>대표 사진과 여러 장의 사진, 프로필 커버를 한 곳에서 설정해요.</p></div></div>
          <fieldset className={styles.coverFieldset}>
            <legend>커버 설정 <small>선택 사항</small></legend>
            <div className={styles.coverCurrentPreview}><ProfileCover styleId={profile.coverStyle||undefined} photo={profile.coverPhoto} color={profile.coverColor||undefined}/></div>
            <div className={styles.coverControls}>
              <label className={styles.coverUpload}><input type="file" accept="image/*" onChange={addCoverPhoto}/><span>{profile.coverPhoto?"커버 사진 변경":"커버 사진 업로드"}</span></label>
              {(profile.coverPhoto||profile.coverColor||profile.coverStyle)&&<button type="button" onClick={()=>{setProfile(current=>({...current,coverPhoto:"",coverColor:"",coverStyle:""}));setSaved(false)}}>기본 커버</button>}
            </div>
            <div className={styles.coverOptionGroup}><p>단색</p><div className={styles.coverColorChoices}>
              <button type="button" className={`${styles.coverColorChoice} ${!profile.coverColor&&!profile.coverPhoto&&!profile.coverStyle?styles.coverSelected:""}`} aria-pressed={!profile.coverColor&&!profile.coverPhoto&&!profile.coverStyle} onClick={()=>{setProfile(current=>({...current,coverPhoto:"",coverColor:"",coverStyle:""}));setSaved(false)}}><span className={styles.coverDefaultSwatch}/><span>기본</span></button>
              {profileCoverColors.map(color=><button type="button" key={color.id} className={`${styles.coverColorChoice} ${profile.coverColor===color.id?styles.coverSelected:""}`} aria-label={`${color.label} 커버 색상`} aria-pressed={profile.coverColor===color.id} onClick={()=>{setProfile(current=>({...current,coverPhoto:"",coverColor:color.id,coverStyle:""}));setSaved(false)}}><span className={styles.coverColorSwatch} style={{backgroundColor:color.value}}/><span>{color.label}</span></button>)}
            </div></div>
            <div className={styles.coverOptionGroup}><p>샘플 패턴</p><div className={styles.coverChoices}>{profileCoverStyles.map(style=><button type="button" key={style.id} className={`${styles.coverChoice} ${!profile.coverPhoto&&!profile.coverColor&&profile.coverStyle===style.id?styles.coverSelected:""}`} aria-pressed={!profile.coverPhoto&&!profile.coverColor&&profile.coverStyle===style.id} onClick={()=>{setProfile(current=>({...current,coverPhoto:"",coverColor:"",coverStyle:style.id}));setSaved(false)}}><ProfileCover styleId={style.id} className={styles.coverSample}/><span>{style.label}</span></button>)}</div></div>
            <p className={styles.coverNote}>사진, 단색, 패턴 중 하나를 고르세요. 설정하지 않으면 기본 커버를 사용합니다.</p>
          </fieldset>
          <p className={styles.photoStepNote}>대표 사진은 미리보기에서 선택하고, 여러 장의 사진은 아래에서 추가하거나 순서를 바꿀 수 있어요.</p>
          <fieldset className={styles.photoManagementFieldset}>
            <legend>프로필 사진 <small>{profile.photos.length}/3</small></legend>
            <div className={styles.photos}>{profile.photos.map((photo,index)=><div key={`${index}-${photo.slice(0,24)}`}><Image src={photo} alt={`프로필 사진 ${index+1}`} width={108} height={135} unoptimized/><div className={styles.photoOrderActions}><button type="button" aria-label={`프로필 사진 ${index+1} 위로 이동`} disabled={index===0} onClick={()=>movePhoto(index,-1)}>↑</button><button type="button" aria-label={`프로필 사진 ${index+1} 삭제`} onClick={()=>{setProfile(current=>({...current,photos:current.photos.filter((_,photoIndex)=>photoIndex!==index)}));setSaved(false)}}>×</button><button type="button" aria-label={`프로필 사진 ${index+1} 아래로 이동`} disabled={index===profile.photos.length-1} onClick={()=>movePhoto(index,1)}>↓</button></div></div>)}{profile.photos.length<3&&<label><input type="file" multiple accept="image/*" onChange={addPhotos}/><b>＋</b><span>사진 추가</span></label>}</div>
            <p className={styles.photoNote}>대표 사진은 첫 번째 사진으로 표시됩니다. 사진을 추가하거나 순서를 조정해 보세요.</p>
            {!profile.photos.length&&<div className={styles.photoPrompt}><p>내 사진으로 인연에게 첫인사를 건네보세요.</p><label className={styles.coverUpload}><input type="file" accept="image/*" aria-label="내 프로필 사진 업로드" onChange={addPrimaryPhoto}/><span>내 사진 올리기</span></label></div>}
          </fieldset>
          {saved&&<p className={styles.saved}>프로필을 안전하게 저장했습니다.</p>}
        </>}
        {error&&<p className={styles.error}>{error}</p>}<div className={styles.actions}><button type="button" disabled={currentStepIndex===0} onClick={goToPreviousStep}>이전</button><button type="button" onClick={next}>{isFinalStep?(editing?"변경 사항 저장":userId?"프로필 페이지로 이동":"다음: 계정 만들기 →"):"다음 단계 →"}</button></div>
      </section>
      <aside className={`${styles.preview} ${step===7?styles.previewWithPhotoPicker:""}`} data-profile-theme={profile.profileTheme||undefined}>
        <p>LIVE PREVIEW</p>
        <article>
          <div className={styles.previewPhoto}>
            {profile.photos[0]?<Image src={profile.photos[0]} alt="대표 프로필" width={390} height={360} unoptimized/>:<ProfilePlaceholderPhoto role={profile.role}/>}
            <label className={styles.previewPhotoPicker}><input type="file" accept="image/*" aria-label="대표 프로필 사진 선택 또는 변경" onChange={addPrimaryPhoto}/><span>{profile.photos[0]?"대표 사진 변경":"내 사진 올리기"}</span></label>
          </div>
          <section>
            <h3>{profile.nickname||"새로운 인연"}</h3>
            <p><GenderIcon role={profile.role}/>{[profile.age||"나이대",profileStandout(profile)].filter(Boolean).join(" · ")}</p>
            <strong>{profile.emojis.join(" ")}</strong>
            <blockquote>“{profile.bio||"함께 만들고 싶은 일상을 들려주세요."}”</blockquote>
            <div>{profile.personality.slice(0,3).map(item=><span key={item}>{item}</span>)}</div>
            <dl><dt>지역</dt><dd>{profile.locations.join(" · ")||"선택 전"}</dd><dt>결혼</dt><dd>{[profile.marriageHistory,profile.marriageTiming].filter(Boolean).join(" · ")||"선택 전"}</dd></dl>
          </section>
        </article>
      </aside>
    </main>
  </div>;
}