const base = "https://return.invalid";

export function safeReturnPath(value:string|null|undefined):string|null {
  if(!value||value.length>1000||!value.startsWith("/")||value.startsWith("//")||value.includes("\\")||/[\u0000-\u001f\u007f]/.test(value))return null;
  try{
    const url=new URL(value,base);
    if(url.origin!==base||url.pathname.startsWith("//")||url.pathname==="/signup"||url.pathname==="/signup/")return null;
    return `${url.pathname}${url.search}${url.hash}`;
  }catch{return null;}
}
