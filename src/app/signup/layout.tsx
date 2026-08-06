import type { Metadata } from "next";

export const metadata:Metadata={
  title:"회원가입 및 로그인",
  description:"나의결혼 계정을 만들거나 로그인하고, 프로필 검토 상태와 나에게 온 관심을 안전하게 확인하세요.",
  alternates:{canonical:"/signup"},
  robots:{index:false,follow:false},
};

export default function SignupLayout({children}:{children:React.ReactNode}){return children;}
