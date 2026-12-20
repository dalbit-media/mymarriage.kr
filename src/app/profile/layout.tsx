import type { Metadata } from "next";

export const metadata:Metadata={
  title:"익명 결혼 프로필 만들기",
  description:"무료로 익명 프로필을 등록하세요. 회원 사진과 상세 프로필은 유료 멤버십 회원에게만 공개됩니다.",
  alternates:{canonical:"/profile"},
  robots:{index:false,follow:false},
};

export default function ProfileLayout({children}:{children:React.ReactNode}){return children;}
