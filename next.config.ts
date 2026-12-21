import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.pexels.com" },
      { protocol: "https", hostname: "wedding.seoulwomen.or.kr", pathname: "/app/uploads/**" },
      { protocol: "https", hostname: "www.eshare.go.kr", pathname: "/UserPortal/Upv/203203/fileDetail.do" },
      { protocol: "https", hostname: "familyseoul.or.kr", pathname: "/sites/default/files/**" },
      { protocol: "https", hostname: "mediahub.seoul.go.kr", pathname: "/uploads/mediahub/**" },
      { protocol: "https", hostname: "d31gm4xoou1wz2.cloudfront.net", pathname: "/web/_public/images/logo/**" },
      { protocol: "https", hostname: "www.iwedding.co.kr", pathname: "/images/iwedding.png" },
    ],
  },
  async rewrites() {
    return [
      { source: "/stories", destination: "/marriage-stories" },
      { source: "/stories/:slug", destination: "/marriage-stories/:slug" },
    ];
  },
  async headers() {
    return [{ source:"/(.*)", headers:[
      { key:"X-Content-Type-Options", value:"nosniff" },
      { key:"X-Frame-Options", value:"DENY" },
      { key:"Referrer-Policy", value:"strict-origin-when-cross-origin" },
      { key:"Permissions-Policy", value:"camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};

export default nextConfig;
