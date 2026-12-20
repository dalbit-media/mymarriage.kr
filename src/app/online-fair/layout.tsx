import type { Metadata } from "next";
import { getSiteUrl } from "../site-config";

export const metadata:Metadata={
  title:"온라인 결혼 박람회 | 웨딩 업체와 직접 연결",
  description:"웨딩홀, 스튜디오, 드레스, 메이크업, 예물, 신혼여행 등 결혼 준비에 필요한 업체를 한곳에서 비교하고 직접 연락하세요.",
  keywords:["온라인 결혼 박람회","웨딩 박람회","웨딩홀","스드메","예물","신혼여행","결혼 준비"],
  alternates:{canonical:"/online-fair"},
  openGraph:{title:"온라인 결혼 박람회 | 나의결혼",description:"결혼 준비에 필요한 웨딩 파트너를 한곳에서 비교하고 직접 만나보세요.",type:"website",locale:"ko_KR",url:"/online-fair"},
  twitter:{card:"summary_large_image",title:"온라인 결혼 박람회 | 나의결혼",description:"결혼 준비에 필요한 웨딩 파트너를 한곳에서 비교하고 직접 만나보세요."},
};

export default function OnlineFairLayout({children}:{children:React.ReactNode}){
  const structuredData={"@context":"https://schema.org","@type":"CollectionPage",name:"나의결혼 온라인 박람회",description:metadata.description,url:`${getSiteUrl()}/online-fair`,inLanguage:"ko-KR"};
  return <>{children}<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,"\\u003c")}}/></>;
}
