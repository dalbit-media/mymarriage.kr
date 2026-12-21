"use client";

import { type FormEvent, useState } from "react";
import styles from "../admin.module.css";

type Setting = {
  key: string;
  label: string;
  group: string;
  secret: boolean;
  description: string;
  value: string;
  configured: boolean;
  source: string;
};

type DeploymentSetting = { key: string; value: string; description: string };
const sourceLabel: Record<string, string> = { admin: "관리자 설정", environment: "환경 변수", default: "기본값" };

export default function SettingsForm({initialSettings,deployment}:{initialSettings:Setting[];deployment:DeploymentSetting[]}) {
  const [settings,setSettings]=useState(initialSettings);
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(initialSettings.map(setting=>[setting.key,setting.value])));
  const [secrets,setSecrets]=useState<Record<string,string>>({});
  const [reset,setReset]=useState<string[]>([]);
  const [clear,setClear]=useState<string[]>([]);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);

  const toggleKey=(list:string[],key:string,setList:(value:string[])=>void)=>{
    setList(list.includes(key)?list.filter(item=>item!==key):[...list,key]);
  };

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response=await fetch("/api/admin/settings",{
        method:"PUT",
        headers:{"content-type":"application/json","x-mymarriage-request":"1"},
        body:JSON.stringify({
          values:{
            ...Object.fromEntries(settings.filter(setting=>!setting.secret&&values[setting.key]!==setting.value).map(setting=>[setting.key,values[setting.key]])),
            ...Object.fromEntries(Object.entries(secrets).filter(([,value])=>value.trim()!=="")),
          },
          reset,
          clear,
        }),
      });
      const result=await response.json() as {error?:string;settings?:Setting[]};
      if(!response.ok||!result.settings)throw new Error(result.error??"설정을 저장하지 못했습니다.");
      setSettings(result.settings);
      setValues(Object.fromEntries(result.settings.map(setting=>[setting.key,setting.value])));
      setSecrets({});
      setReset([]);
      setClear([]);
      setMessage("설정을 저장했습니다.");
    } catch (cause) {
      setError(cause instanceof Error?cause.message:"설정을 저장하지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  const groups=[...new Set(settings.map(setting=>setting.group))];
  return <form className={styles.settingsForm} onSubmit={save}>
    {groups.map(group=><section className={styles.settingsGroup} key={group}>
      <h2>{group}</h2>
      <div className={styles.settingsGrid}>{settings.filter(setting=>setting.group===group).map(setting=><div className={styles.settingField} key={setting.key}>
        <span className={styles.settingHeading}>{setting.label}<small>{setting.configured?`${sourceLabel[setting.source]??setting.source} · 설정됨`:"미설정"}</small></span>
        {["ENGAGEMENT_BASELINES_ENABLED","SUPPORT_ENABLED","SUPPORT_AI_ENABLED"].includes(setting.key)?<select aria-label={setting.label} disabled={reset.includes(setting.key)||clear.includes(setting.key)} value={values[setting.key]??""} onChange={event=>setValues(current=>({...current,[setting.key]:event.target.value}))}><option value="true">사용</option><option value="false">사용 안 함</option></select>:<input
          type={setting.secret?"password":"text"}
          disabled={reset.includes(setting.key)||clear.includes(setting.key)}
          aria-label={setting.label}
          value={setting.secret?secrets[setting.key]??"":values[setting.key]??""}
          placeholder={setting.secret?(setting.configured?"비밀 값은 표시되지 않습니다. 변경할 때만 입력":"비밀 값을 입력하세요"):setting.value}
          autoComplete="new-password"
          onChange={event=>setting.secret?setSecrets(current=>({...current,[setting.key]:event.target.value})):setValues(current=>({...current,[setting.key]:event.target.value}))}
        />}
        <small>{setting.description}</small>
        <div className={styles.settingActions}>
          <label><input type="checkbox" checked={reset.includes(setting.key)} onChange={()=>{toggleKey(reset,setting.key,setReset);setClear(current=>current.filter(key=>key!==setting.key))}}/> 환경 변수 값으로 되돌리기</label>
          <label><input type="checkbox" checked={clear.includes(setting.key)} onChange={()=>{toggleKey(clear,setting.key,setClear);setReset(current=>current.filter(key=>key!==setting.key))}}/> 값 비우기</label>
        </div>
      </div>)}</div>
    </section>)}
    <section className={styles.settingsGroup}>
      <h2>배포 환경 전용</h2>
      <p className={styles.deploymentNote}>아래 값은 앱이 시작되기 전 사용되므로 관리자 화면에서 바꿀 수 없습니다. 호스팅 환경 변수와 재시작이 필요합니다.</p>
      <div className={styles.deploymentGrid}>{deployment.map(item=><div key={item.key}><strong>{item.key}</strong><code>{item.value}</code><small>{item.description}</small></div>)}</div>
    </section>
    {message&&<p className={styles.settingsMessage} role="status">{message}</p>}
    {error&&<p className={styles.settingsError} role="alert">{error}</p>}
    <button className={styles.settingsSubmit} type="submit" disabled={pending}>{pending?"저장 중...":"설정 저장"}</button>
  </form>;
}
