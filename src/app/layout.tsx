import type { Metadata } from "next";
import { Gowun_Batang, Noto_Sans_KR } from "next/font/google";
import "./globals.css";
import GoogleAnalytics from "./google-analytics";
import ProductTelemetry from "./product-telemetry";
import ScrollToTop from "./scroll-to-top";
import SiteFooter from "./site-footer";
import { company, siteDescription, siteName, siteUrl } from "./site-config";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-sans",
  subsets: ["latin"],
});

const gowunBatang = Gowun_Batang({
  variable: "--font-serif",
  weight: ["400", "700"],
  subsets: ["latin"],
});

const socialImage="https://images.pexels.com/photos/14348498/pexels-photo-14348498.jpeg?auto=compress&cs=tinysrgb&w=1200&h=630&fit=crop";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${siteName} | 90% 이상 합리적인 C2C 결혼 매칭`, template: `%s | ${siteName}` },
  description: siteDescription,
  applicationName: siteName,
  authors: [{ name: siteName, url: siteUrl }],
  creator: siteName,
  publisher: company.legalName,
  category: "결혼 매칭",
  keywords: ["결혼", "결혼정보회사", "결혼 매칭", "C2C 매칭", "소개팅", "배우자 찾기", "온라인 결혼정보"],
  alternates: { canonical: "/" },
  openGraph: { title: `${siteName} | 합리적인 C2C 결혼 매칭`, description: siteDescription, type: "website", locale: "ko_KR", url: siteUrl, siteName, images:[{url:socialImage,width:1200,height:630,alt:"나의결혼 C2C 결혼 매칭"}] },
  twitter: { card: "summary_large_image", title: `${siteName} | 합리적인 C2C 결혼 매칭`, description: siteDescription, images:[socialImage] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION?.trim()||undefined },
  formatDetection: { email: false, address: false, telephone: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const structuredData={
    "@context":"https://schema.org",
    "@graph":[
      {"@type":"Organization","@id":`${siteUrl}/#organization`,name:company.legalName,alternateName:siteName,url:siteUrl,email:company.email,telephone:company.telephone,address:{"@type":"PostalAddress",streetAddress:company.address,addressLocality:"성동구",addressRegion:"서울특별시",addressCountry:"KR"}},
      {"@type":"WebSite","@id":`${siteUrl}/#website`,url:siteUrl,name:siteName,description:siteDescription,inLanguage:"ko-KR",publisher:{"@id":`${siteUrl}/#organization`}},
    ],
  };
  return (
    <html lang="ko" className={`${notoSansKr.variable} ${gowunBatang.variable}`}>
      <body>{children}<SiteFooter/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,"\\u003c")}}/><GoogleAnalytics/><ProductTelemetry/><ScrollToTop/></body>
    </html>
  );
}
