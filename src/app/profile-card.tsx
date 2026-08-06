import Image from "next/image";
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
  locked?:boolean;
  badge?:string;
  actionLabel?:string;
  onAction?:()=>void;
};

export default function ProfileCard({name,meta,standout,image,emojis,bio,tags,location,marriage,locked=false,badge,actionLabel,onAction}:ProfileCardProps) {
  const cardStandout=standout||(locked?tags[1]:"");
  return <article className={styles.card}>
    <div className={`${styles.photo} ${locked?styles.locked:""}`}>
      {image?<Image src={image} alt={`${name} 대표 프로필`} width={390} height={370} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 33vw, 390px" unoptimized={image.startsWith("data:")}/>:<span>{emojis[0]||name.slice(0,1)||"결"}<small>익명 프로필</small></span>}
      {(badge||locked)&&<b>{badge??"멤버십 공개"}</b>}
    </div>
    <section>
      <h3>{name}</h3>
      <p>{[meta,cardStandout].filter(Boolean).join(" · ")}</p>
      <strong>{emojis.join(" ")}</strong>
      <blockquote>“{bio||"함께 만들고 싶은 일상을 들려주세요."}”</blockquote>
      <div className={styles.tags}>{tags.filter(Boolean).slice(0,3).map(tag=><span key={tag}>{tag}</span>)}</div>
      {(location||marriage)&&<dl>{location&&<><dt>지역</dt><dd>{location}</dd></>}{marriage&&<><dt>결혼</dt><dd>{marriage}</dd></>}</dl>}
      {onAction&&<button type="button" onClick={onAction}>{actionLabel??"상세 프로필 보기"}</button>}
    </section>
  </article>;
}
