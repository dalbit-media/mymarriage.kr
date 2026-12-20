import Image from "next/image";
import styles from "./profile-cover.module.css";

export const profileCoverStyles = [
  { id: "garden", label: "정원" },
  { id: "sunset", label: "노을" },
  { id: "coast", label: "바다" },
  { id: "blossom", label: "꽃잎" },
  { id: "night", label: "별빛" },
] as const;

export const profileCoverColors = [
  { id: "sage", label: "세이지", value: "#617a6c" },
  { id: "blue", label: "블루", value: "#5c768e" },
  { id: "rose", label: "로즈", value: "#b9777e" },
  { id: "lavender", label: "라벤더", value: "#837b9d" },
  { id: "sand", label: "샌드", value: "#ba9f79" },
  { id: "charcoal", label: "차콜", value: "#43494a" },
] as const;

export type ProfileCoverStyle = typeof profileCoverStyles[number]["id"];
export type ProfileCoverColor = typeof profileCoverColors[number]["id"];

export function isProfileCoverStyle(value: unknown): value is ProfileCoverStyle {
  return typeof value === "string" && profileCoverStyles.some(style => style.id === value);
}

export function isProfileCoverColor(value: unknown): value is ProfileCoverColor {
  return typeof value === "string" && profileCoverColors.some(color => color.id === value);
}

export default function ProfileCover({ styleId, photo, color, className }: {
  styleId?: ProfileCoverStyle;
  photo?: string;
  color?: ProfileCoverColor;
  className?: string;
}) {
  const backgroundColor = profileCoverColors.find(option => option.id === color)?.value;
  return <div className={`${styles.cover} ${className ?? ""}`} data-style={styleId ?? "none"} style={backgroundColor ? { backgroundColor } : undefined}>
    {photo && <Image src={photo} alt="프로필 커버 사진" fill sizes="100vw" unoptimized={photo.startsWith("data:")}/>}
  </div>;
}
