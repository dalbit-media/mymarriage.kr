"use client";

import Image from "next/image";
import { type CSSProperties, useState } from "react";

export default function ResponsiveImage({src,alt,sizes,fit="cover",unoptimized=false}:{src:string;alt:string;sizes:string;fit?:CSSProperties["objectFit"];unoptimized?:boolean}){
  const [failed,setFailed]=useState(false);
  return <Image src={src} alt={alt} fill sizes={sizes} style={{objectFit:fit}} unoptimized={unoptimized||failed} onError={()=>setFailed(true)}/>;
}
