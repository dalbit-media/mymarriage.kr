export const profileThemes = [
  { id: "sage", label: "세이지", surface: "#f1f5f0", accent: "#526e5c" },
  { id: "rose", label: "로즈", surface: "#fbf1ef", accent: "#9b6269" },
  { id: "blue", label: "블루", surface: "#eef3f8", accent: "#536c84" },
  { id: "sand", label: "샌드", surface: "#f7f2e9", accent: "#8e704c" },
] as const;

export type ProfileTheme = typeof profileThemes[number]["id"];

export function isProfileTheme(value: unknown): value is ProfileTheme {
  return typeof value === "string" && profileThemes.some(theme => theme.id === value);
}
