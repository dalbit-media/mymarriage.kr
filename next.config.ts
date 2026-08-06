import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.pexels.com" }],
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
