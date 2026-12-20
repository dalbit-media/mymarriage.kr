import styles from "./profile-placeholder.module.css";

export default function ProfilePlaceholderPhoto({ role = "", className = "" }: { role?: string; className?: string }) {
  const variant = role === "예비 신부" ? "female" : role === "예비 신랑" ? "male" : "neutral";
  const background = variant === "female" ? "#f1e6e3" : variant === "male" ? "#e4ebe7" : "#eeeae4";
  const accent = variant === "female" ? "#997f7b" : variant === "male" ? "#698376" : "#8d9690";
  const label = variant === "female" ? "여성" : variant === "male" ? "남성" : "기본";
  return <div className={`${styles.placeholder} ${className}`} data-profile-placeholder="no-photo" data-placeholder-role={variant}>
    <svg className={styles.illustration} viewBox="0 0 480 600" role="img" aria-label={`${label} 프로필 사진 미등록 일러스트`} preserveAspectRatio="xMidYMid slice">
      <rect width="480" height="600" fill={background}/>
      {variant === "female" && <path d="M171 304v-67c0-93 138-93 138 0v67l-32-10h-74z" fill={accent}/>}
      {variant === "male" && <path d="M184 242v-20c0-74 112-74 112 0v20z" fill={accent}/>}
      <rect x="223" y="285" width="34" height="48" rx="12" fill="#fbf7f1"/>
      <circle cx="240" cy="250" r="49" fill="#fbf7f1" stroke={variant === "neutral" ? accent : undefined} strokeWidth="3"/>
      {variant === "female" && <path d="M190 239c2-32 21-52 50-52 31 0 49 20 50 51-23-6-40-19-51-34-11 17-27 29-49 35z" fill={accent}/>}
      {variant === "male" && <path d="M190 239c4-31 23-52 57-52 20 0 37 8 49 24-23 4-43 3-62-8-6 17-23 30-44 36z" fill={accent}/>}
      <path d="M131 424v-20c0-53 43-89 109-89s109 36 109 89v20z" fill={accent}/>
      <path d="M216 316q24 22 48 0" fill="none" stroke={background} strokeWidth="3" strokeLinecap="round"/>
    </svg>
    <span className={styles.caption} aria-label="프로필 사진 미등록 · 기본 일러스트" title="프로필 사진 미등록 · 기본 일러스트"><small>사진 미등록</small></span>
  </div>;
}
