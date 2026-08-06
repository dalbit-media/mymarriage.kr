import type { Metadata } from "next";

export const metadata:Metadata={
  title:"익명 결혼 프로필 만들기",
  description:"가입 전에 나의 결혼 가치관과 생활 계획을 담은 익명 프로필을 만들고, 계정 연결 후 관심과 매칭을 확인하세요.",
  alternates:{canonical:"/profile"},
  robots:{index:false,follow:false},
};

export default function ProfileLayout({children}:{children:React.ReactNode}){return children;}
