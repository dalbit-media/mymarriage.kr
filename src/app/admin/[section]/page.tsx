import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFullAdmin } from "../../../lib/admin";
import { getAdminSection } from "../../../lib/admin-analytics";
import styles from "../admin.module.css";

function display(value:unknown){if(typeof value==="number")return value.toLocaleString();if(typeof value==="string"&&value.includes("T")){const date=new Date(value);if(!Number.isNaN(date.valueOf()))return date.toLocaleString("ko-KR");}return String(value??"");}

export default async function AdminSectionPage({params}:PageProps<"/admin/[section]">){
  await requireFullAdmin();
  const {section}=await params;
  const data=getAdminSection(section);
  if(!data)notFound();
  return <main className={styles.main}><Link className={styles.back} href="/admin">← 운영 개요</Link><header className={styles.heading}><div><p className={styles.eyebrow}>ADMIN ANALYTICS</p><h1>{data.title}</h1></div><p>{data.description}</p></header>{data.rows.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr>{data.columns.map(column=><th key={column}>{column}</th>)}</tr></thead><tbody>{data.rows.map((row,index)=><tr key={index}>{Object.values(row).map((value,valueIndex)=><td key={valueIndex}>{display(value)}</td>)}</tr>)}</tbody></table></div>:<div className={styles.empty}>표시할 데이터가 없습니다.</div>}{"paths" in data&&data.paths&&<section className={styles.subsection}><h2>경로별 클릭과 조회</h2><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>경로</th><th>이벤트</th><th>사용자</th></tr></thead><tbody>{data.paths.map((row,index)=><tr key={index}>{Object.values(row).map((value,valueIndex)=><td key={valueIndex}>{display(value)}</td>)}</tr>)}</tbody></table></div></section>}</main>;
}
