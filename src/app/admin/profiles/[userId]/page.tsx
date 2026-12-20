import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { recordAdminAction, requireFullAdmin } from "../../../../lib/admin";
import { getDatabase } from "../../../../lib/database";
import { formatProfileSelections } from "../../../../lib/profile-format";
import styles from "../../admin.module.css";

export default async function AdminProfileDetailPage({params}:PageProps<"/admin/profiles/[userId]">) {
  const admin=await requireFullAdmin();
  const {userId}=await params;
  const profile=getDatabase().prepare(`
    SELECT users.id,users.email,users.phone,users.auth_provider,users.created_at,profiles.data,profiles.updated_at
    FROM users JOIN profiles ON profiles.user_id=users.id WHERE users.id=?
  `).get(userId) as {id:string;email:string|null;phone:string|null;auth_provider:string;created_at:string;data:string;updated_at:string}|undefined;
  if(!profile)notFound();
  recordAdminAction(admin.id,"profile_viewed","profile",userId);
  let data:Record<string,unknown>;
  try {
    const parsed=JSON.parse(profile.data) as unknown;
    if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("invalid_profile");
    data=parsed as Record<string,unknown>;
  } catch {
    data={rawProfileData:profile.data};
  }
  const photos=Array.isArray(data.photos)?data.photos.filter((photo):photo is string=>typeof photo==="string"&&photo.startsWith("data:image/")):[];
  const fields=Object.entries(data).filter(([key])=>key!=="photos");
  return <main className={styles.main}>
    <Link className={styles.back} href="/admin/profiles">← 전체 프로필</Link>
    <header className={styles.heading}><div><p className={styles.eyebrow}>PROFILE DETAILS</p><h1>{String(data.nickname??"회원 프로필")}</h1></div><p>{profile.email??profile.phone??"연락처 없음"} · {profile.auth_provider} · 가입 {new Date(profile.created_at).toLocaleDateString("ko-KR")}</p></header>
    <section className={styles.profileDetails}>
      <div><h2>등록 사진 ({photos.length})</h2>{photos.length?<div className={styles.profilePhotos}>{photos.map((photo,index)=><Image key={index} src={photo} alt={`프로필 사진 ${index+1}`} width={240} height={300} unoptimized/>)}</div>:<p>등록된 사진이 없습니다.</p>}</div>
      <div><h2>프로필 정보</h2><dl>{fields.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{key==="job"||key==="industry"?formatProfileSelections(value):typeof value==="string"?value:JSON.stringify(value)}</dd></div>)}</dl></div>
    </section>
  </main>;
}
