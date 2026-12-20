import type { MetadataRoute } from "next";
import { siteDescription, siteName } from "./site-config";

export default function manifest():MetadataRoute.Manifest {
  return {
    name:`${siteName} - C2C 결혼 매칭`,
    short_name:siteName,
    description:siteDescription,
    start_url:"/",
    display:"standalone",
    background_color:"#fffdf9",
    theme_color:"#293730",
    lang:"ko-KR",
    icons:[
      {src:"/icon-192.png",sizes:"192x192",type:"image/png"},
      {src:"/icon-512.png",sizes:"512x512",type:"image/png"},
    ],
  };
}
