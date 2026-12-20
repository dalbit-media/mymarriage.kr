import Link from "next/link";
import { GenderIcon } from "../../profile-card";
import { requireFullAdmin } from "../../../lib/admin";
import { getDatabase } from "../../../lib/database";
import { formatProfileSelections } from "../../../lib/profile-format";
import styles from "../admin.module.css";

const pageSize=50;

export default async function AdminProfilesPage({searchParams}:PageProps<"/admin/profiles">) {
  await requireFullAdmin();
  const search=await searchParams;
  const query=typeof search.q==="string"?search.q.trim().slice(0,100):"";
  const page=Math.max(1,Number.parseInt(typeof search.page==="string"?search.page:"1",10)||1);
  const database=getDatabase();
  const pattern=`%${query}%`;
  const filter=query?"WHERE profiles.data LIKE ? OR COALESCE(users.email,'') LIKE ? OR COALESCE(users.phone,'') LIKE ?":"";
  const parameters=query?[pattern,pattern,pattern]:[];
  const total=Number((database.prepare(`SELECT COUNT(*) AS count FROM profiles JOIN users ON users.id=profiles.user_id ${filter}`).get(...parameters) as {count:number}).count);
  const profiles=database.prepare(`
    SELECT users.id,users.email,users.phone,users.created_at,profiles.updated_at,
      json_extract(profiles.data,'$.nickname') AS nickname,
      json_extract(profiles.data,'$.role') AS role,
      json_extract(profiles.data,'$.age') AS age,
      json_extract(profiles.data,'$.job') AS job,
      json_extract(profiles.data,'$.industry') AS industry,
      json_extract(profiles.data,'$.location') AS location
    FROM profiles JOIN users ON users.id=profiles.user_id ${filter}
    ORDER BY profiles.updated_at DESC LIMIT ? OFFSET ?
  `).all(...parameters,pageSize,(page-1)*pageSize) as {id:string;email:string|null;phone:string|null;created_at:string;updated_at:string;nickname:string|null;role:string|null;age:string|null;job:string|null;industry:string|null;location:string|null}[];
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const href=(nextPage:number)=>`/admin/profiles?${new URLSearchParams({...(query?{q:query}:{}),page:String(nextPage)})}`;
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>MEMBER DIRECTORY</p><h1>전체 프로필</h1></div><p>등록된 프로필 {total.toLocaleString("ko-KR")}개 · 사용자 정보는 관리자에게만 표시됩니다.</p></header>
    <form className={styles.searchForm}><input type="search" name="q" defaultValue={query} placeholder="닉네임, 연락처, 프로필 내용 검색"/><button type="submit">검색</button></form>
    {profiles.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>닉네임</th><th>계정</th><th>성별·나이</th><th>직업·지역</th><th>수정일</th><th>상세</th></tr></thead><tbody>{profiles.map(profile=><tr key={profile.id}><td>{profile.nickname??"닉네임 없음"}</td><td>{profile.email??profile.phone??"연락처 없음"}</td><td><GenderIcon role={profile.role??""}/>{profile.age}</td><td>{[formatProfileSelections(profile.job),formatProfileSelections(profile.industry),profile.location].filter(Boolean).join(" · ")}</td><td>{new Date(profile.updated_at).toLocaleString("ko-KR")}</td><td><Link href={`/admin/profiles/${profile.id}`}>전체 내용</Link></td></tr>)}</tbody></table></div>:<div className={styles.empty}>검색 조건에 맞는 프로필이 없습니다.</div>}
    <nav className={styles.pagination} aria-label="프로필 페이지"><span>{page} / {pages} 페이지</span>{page>1&&<Link href={href(page-1)}>이전</Link>}{page<pages&&<Link href={href(page+1)}>다음</Link>}</nav>
  </main>;
}
