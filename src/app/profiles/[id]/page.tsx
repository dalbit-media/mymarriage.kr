import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProfileLikeButton from "../../profile-like-button";
import ProfileCard from "../../profile-card";
import { seedProfiles } from "../../catalog-data";
import { getDatabase } from "../../../lib/database";
import { getMembershipStatus } from "../../../lib/membership";
import { getCurrentUser } from "../../../lib/session";
import ProfileCover, { isProfileCoverColor, isProfileCoverStyle, ProfileCoverColor, ProfileCoverStyle } from "../../profile-cover";
import { isProfileTheme, ProfileTheme } from "../../profile-theme";
import ProfilePhotoImpression from "./profile-photo-impression";
import ProfileSaveButton from "./profile-save-button";
import styles from "./profile-details.module.css";

type ProfileData = {
  role?: unknown;
  age?: unknown;
  height?: unknown;
  weight?: unknown;
  body?: unknown;
  photos?: unknown;
  personality?: unknown;
  mbti?: unknown;
  emojis?: unknown;
  job?: unknown;
  industry?: unknown;
  education?: unknown;
  schools?: unknown;
  income?: unknown;
  worth?: unknown;
  bio?: unknown;
  locations?: unknown;
  location?: unknown;
  relocation?: unknown;
  marriageHistory?: unknown;
  marriageTiming?: unknown;
  children?: unknown;
  hasChildren?: unknown;
  existingChildrenCount?: unknown;
  custody?: unknown;
  dualIncome?: unknown;
  housing?: unknown;
  religion?: unknown;
  smoking?: unknown;
  drinking?: unknown;
  nickname?: unknown;
  coverPhoto?: unknown;
  coverStyle?: unknown;
  coverColor?: unknown;
  profileTheme?: unknown;
};

const text = (value: unknown) => typeof value === "string" ? value : "";
const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];

function ProfileHero({ name, meta, coverPhoto, coverStyle, coverColor }: { name: string; meta: string; coverPhoto?: string; coverStyle: ProfileCoverStyle|""; coverColor?: ProfileCoverColor|"" }) {
  return <section className={styles.profileHero}>
    <ProfileCover className={styles.heroCover} styleId={coverStyle||undefined} photo={coverPhoto} color={coverColor||undefined}/>
    <div><p>PROFILE</p><h1>{name}</h1>{meta&&<span>{meta}</span>}</div>
  </section>;
}

export default async function ProfileDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return <main className={styles.page}><section className={styles.access}><h1>로그인이 필요합니다</h1><p>회원 프로필은 로그인 후 확인할 수 있습니다.</p><Link href="/login">로그인하기</Link></section></main>;
  }
  const isOwnProfile = user.id === id;
  if (!isOwnProfile && !getMembershipStatus(user.id).active) {
    return <main className={styles.page}><section className={styles.access}><h1>멤버십 회원 전용 프로필</h1><p>회원님의 프로필과 사진은 멤버십 회원만 확인할 수 있습니다.</p><Link href="/profile">멤버십 확인하기</Link></section></main>;
  }

  const sample = seedProfiles.find(profile => profile.id === id);
  if (sample) {
    return <main className={styles.page}>
      <header className={styles.header}><Link href="/profile">← 내 프로필로 돌아가기</Link><span>프로필 상세</span></header>
      <ProfileHero name={sample.name} meta={sample.meta} coverStyle={sample.coverStyle??"garden"}/>
      <div className={styles.content}>
        <div className={styles.card}><ProfileCard name={sample.name} meta={sample.meta} standout={sample.tags[1]} image={sample.image} emojis={sample.emojis} bio={sample.bio} tags={sample.tags} location={sample.tags[2]}/></div>
        <section className={styles.details}><p className={styles.eyebrow}>PROFILE STORY</p><h1>{sample.name}</h1><p className={styles.bio}>{sample.bio}</p><dl><div><dt>관심사</dt><dd>{sample.emojis.join(" ")}</dd></div><div><dt>성향</dt><dd>{sample.tags.join(" · ")}</dd></div></dl></section>
      </div>
    </main>;
  }

  const database = getDatabase();
  const row = database.prepare(`
    SELECT profiles.user_id, profiles.data
    FROM profiles JOIN users ON users.id = profiles.user_id
    WHERE profiles.user_id = ?
  `).get(id) as { user_id: string; data: string } | undefined;
  if (!row) notFound();
  const initiallySaved = !isOwnProfile && Boolean(database.prepare("SELECT 1 FROM profile_saves WHERE profile_user_id = ? AND saver_user_id = ?").get(id, user.id));

  const profile = JSON.parse(row.data) as ProfileData;
  const name = text(profile.nickname) || "익명의 인연";
  const role = text(profile.role);
  const age = text(profile.age);
  const photos = list(profile.photos);
  const emojis = list(profile.emojis);
  const personality = list(profile.personality);
  const locations = list(profile.locations);
  const jobs = list(profile.job);
  const industries = list(profile.industry);
  const schools = list(profile.schools);
  const coverStyle: ProfileCoverStyle|"" = isProfileCoverStyle(profile.coverStyle) ? profile.coverStyle : "";
  const coverColor: ProfileCoverColor|"" = isProfileCoverColor(profile.coverColor) ? profile.coverColor : "";
  const profileTheme: ProfileTheme|"" = isProfileTheme(profile.profileTheme) ? profile.profileTheme : "";
  const coverPhoto = text(profile.coverPhoto);
  const detailRows = [
    ["기본 정보", [age, text(profile.height), text(profile.weight), text(profile.body)].filter(Boolean)],
    ["생활 기반", [...locations, text(profile.relocation), ...jobs, ...industries].filter(Boolean)],
    ["학력", [text(profile.education), ...schools].filter(Boolean)],
    ["경제", [text(profile.income), text(profile.worth)].filter(Boolean)],
    ["결혼·가정", [text(profile.marriageHistory), text(profile.hasChildren), text(profile.existingChildrenCount), text(profile.custody), text(profile.marriageTiming), text(profile.children), text(profile.dualIncome), text(profile.housing)].filter(Boolean)],
    ["가치와 생활", [text(profile.religion), text(profile.smoking), text(profile.drinking)].filter(Boolean)],
    ["성향", [...personality, text(profile.mbti)].filter(Boolean)],
  ].filter(([, values]) => values.length > 0) as [string, string[]][];

  return <main className={styles.page}>
    <header className={styles.header}><Link href="/profile">← 내 프로필로 돌아가기</Link><span>프로필 상세</span></header>
    <ProfileHero name={name} meta={[role, age, ...locations].filter(Boolean).join(" · ")} coverPhoto={coverPhoto} coverStyle={coverStyle} coverColor={coverColor}/>
    <div className={styles.content}>
      <div className={styles.card}><ProfilePhotoImpression profileId={id} photoIndex={0} enabled={!isOwnProfile&&photos.length>0}><ProfileCard name={name} meta={[role, age].filter(Boolean).join(" · ")} image={photos[0]} emojis={emojis} bio={text(profile.bio)} tags={[...personality, text(profile.mbti), ...jobs, ...industries].filter(Boolean)} location={locations.join(" · ")} marriage={[text(profile.marriageHistory), text(profile.marriageTiming)].filter(Boolean).join(" · ")} profileTheme={profileTheme} profileId={!isOwnProfile&&photos[0]?id:undefined} photoLike/></ProfilePhotoImpression></div>
      <section className={styles.details} data-profile-theme={profileTheme||undefined}><p className={styles.eyebrow}>PROFILE STORY</p><h1>{name}</h1>{text(profile.bio)&&<p className={styles.bio}>{text(profile.bio)}</p>}
        {!isOwnProfile&&<ProfileSaveButton profileId={id} initialSaved={initiallySaved}/>}
        {photos.length>1&&<div className={styles.gallery}>{photos.slice(1).map((photo,index)=><ProfilePhotoImpression key={`${index}-${photo.slice(0,40)}`} profileId={id} photoIndex={index+1} enabled={!isOwnProfile}><Image src={photo} alt={`${name} 프로필 사진 ${index+2}`} width={360} height={450} unoptimized={photo.startsWith("data:")}/>{!isOwnProfile&&<ProfileLikeButton profileId={id} photoIndex={index+1}/>}</ProfilePhotoImpression>)}</div>}
        <dl>{detailRows.map(([label,values])=><div key={label}><dt>{label}</dt><dd>{values.join(" · ")}</dd></div>)}</dl>
      </section>
    </div>
  </main>;
}
