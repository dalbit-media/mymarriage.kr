import Image from "next/image";
import { LockKeyhole, Mars, Venus } from "lucide-react";
import Link from "next/link";
import { ProfileTheme } from "./profile-theme";
import ProfileLikeButton from "./profile-like-button";
import ProfileSaveButton from "./profiles/[id]/profile-save-button";
import ProfilePlaceholderPhoto from "./profile-placeholder-photo";
import styles from "./profile-card.module.css";

type ProfileCardProps = {
  name:string;
  meta:string;
  standout?:string;
  image?:string;
  emojis:string[];
  bio:string;
  tags:string[];
  location?:string;
  marriage?:string;
  profileTheme?:ProfileTheme|"";
  href?:string;
  profileId?:string;
  photoLike?:boolean;
  locked?:boolean;
  badge?:string;
  onAction?:()=>void;
  compact?:boolean;
};

export function GenderIcon({role}:{role:string}) {
  const isFemale=role==="예비 신부";
  const isMale=role==="예비 신랑";
  if(!isFemale&&!isMale)return null;
  const Icon=isFemale?Venus:Mars;
  return <span className={styles.genderIcon} role="img" aria-label={isFemale?"여성":"남성"} title={role}><Icon aria-hidden="true" size={19} strokeWidth={3.5}/></span>;
}

export default function ProfileCard({name,meta,standout,image,emojis,bio,tags,location,marriage,profileTheme,href,profileId,photoLike=false,locked=false,badge,onAction,compact=false}:ProfileCardProps) {
  const cardStandout=standout||(locked?tags[1]:"");
  const genderRole=meta.startsWith("예비 신부")?"예비 신부":meta.startsWith("예비 신랑")?"예비 신랑":"";
  const displayMeta=genderRole?meta.slice(genderRole.length).replace(/^\s*·\s*/,""):meta;
  const photo=<div className={`${styles.photo} ${locked?styles.locked:""}`}>
    {image?<Image src={image} alt={locked?"비공개 프로필 사진":`${name} 대표 프로필`} width={390} height={370} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 33vw, 390px" unoptimized={image.startsWith("data:")}/>:<ProfilePlaceholderPhoto role={genderRole}/>}
    {locked?<b className={styles.lockBadge} aria-label="유료 멤버십 전용"><LockKeyhole aria-hidden="true"/></b>:badge&&<b>{badge}</b>}
  </div>;
  return <article className={`${styles.card} ${compact?styles.compact:""}`} data-profile-theme={profileTheme||undefined}>
    <div className={styles.photoFrame}>
      {href?<Link className={styles.photoLink} href={href} aria-label={`${name} 프로필 상세 보기`}>{photo}</Link>:onAction?<button className={styles.photoAction} type="button" onClick={onAction} aria-label={locked?"멤버십 안내":`${name} 프로필 상세 보기`}>{photo}</button>:photo}
      {profileId&&!locked&&(photoLike?image&&<ProfileLikeButton profileId={profileId}/>:<ProfileSaveButton profileId={profileId} compact/>)}
    </div>
    <section>
      <h3>{name}</h3>
      <p><GenderIcon role={genderRole}/>{[displayMeta,cardStandout].filter(Boolean).join(" · ")}</p>
      {<><strong>{emojis.join(" ")}</strong><blockquote>“{bio||"함께 만들고 싶은 일상을 들려주세요."}”</blockquote><div className={styles.tags}>{tags.filter(Boolean).slice(0,3).map(tag=><span key={tag}>{tag}</span>)}</div>
      {(location||marriage)&&<dl>{location&&<><dt>지역</dt><dd>{location}</dd></>}{marriage&&<><dt>결혼</dt><dd>{marriage}</dd></>}</dl>}</>}
    </section>
  </article>;
}
