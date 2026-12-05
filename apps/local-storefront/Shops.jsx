import React,{useEffect,useState} from "react";
import BuyerOrderRequest from "./BuyerOrderRequest.jsx";
import {shopperText} from "./commerce-copy.mjs";
import {pack} from "./copy.mjs";
import {publicDestination} from "./destinations.mjs";
export default function Shops({api,locale,setLocale,MerchantHeader}) {
  const selected = () => new URLSearchParams(location.hash.slice(1)).get("shop") || "";
  const [id,setId]=useState(selected), [query,setQuery]=useState(""), [result,setResult]=useState(null), [error,setError]=useState(false), [attempt,retry]=useState(0);
  const t=key=>shopperText(locale,key);
  useEffect(()=>{const change=()=>setId(selected());window.addEventListener("hashchange",change);return ()=>window.removeEventListener("hashchange",change);},[]);
  useEffect(()=>{ let active=true;setResult(null);setError(false);
    api(id?"shops/"+encodeURIComponent(id):"shops").then(x=>{if(active)setResult({id,data:x});}).catch(()=>{if(active)setError(true);});return ()=>{active=false;};
  },[api,id,attempt]);
  const data=result?.id===id ? result.data : null;
  const business=id&&data?.businesses?.[0];
  const matches=(data?.businesses||[]).filter(x=>[x.name,x.service_area].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <><MerchantHeader shop={business || undefined} guestTitle={t("shops")} subtitle={business?.description || t("shops")} {...{locale,setLocale}}/>
    <main className="commerce-panel">{id && <a href="/shops">{t("back")}</a>}
    {error?<div role="alert">{t("error")} <button onClick={()=>retry(n=>n+1)}>{t("reload")}</button></div>:!data?<p role="status">{t("loading")}</p>:!id?<><label>{t("browse")}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <ul className="commerce-list">{matches.map(s=><li key={s.id}><a href={"#shop="+s.id}><strong>{s.name}</strong><span>{s.service_area||s.description}</span></a></li>)}</ul>{!matches.length && <p role="status">{t("empty")}</p>}</>:!business?<p>{t("empty")}</p>:<>
      {business.service_area&&<p>{business.service_area}</p>}{data.products.map(p=><article className="directory-offer" key={p.id}><h2>{p.name}</h2><strong>{pack(locale,p)}</strong><p>{p.description}</p><BuyerOrderRequest {...{api,locale}} product={p}/></article>)}
      {!data.products.length&&<p>{t("untitled")}</p>}{business.links.filter(l=>publicDestination(l.url)).map(l=><p key={l.url}><a href={l.url} rel="noreferrer" target="_blank">{l.label} ↗</a></p>)}</>}</main></>;
}
