import type { Metadata } from "next";

export const metadata:Metadata={
  title:"온라인 박람회 광고 관리",
  description:"나의결혼 온라인 박람회 광고 등록과 입찰을 관리합니다.",
  alternates:{canonical:"/online-fair/manage"},
  robots:{index:false,follow:false,noarchive:true},
};

export default function FairManageLayout({children}:{children:React.ReactNode}){return children;}
