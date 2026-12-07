"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Search, ShieldAlert, UserRoundCog } from "lucide-react";
import { secureFetch } from "@/lib/client-security";
import { cn } from "@/lib/utils";

interface UserAccount {
  id:number; email:string; displayName:string; role:string; status:string;
  emailVerifiedAt:string|null; failedLoginCount:number; lockedUntil:string|null;
  lastLoginAt:string|null; createdAt:string; activeSessionCount:number;
}
interface SecurityEvent {
  id:number;email:string;eventType:string;classification:string;severity:string;outcome:string;
  ipAddress:string;userAgent:string;method:string;path:string;reason:string;createdAt:string;
}
interface AuditEntry {id:number;actor:string;action:string;entityType:string;entityId:string;summary:string;createdAt:string;}
interface Role {slug:string;label:string;permissions:string[];isSystem:boolean;memberCount:number;}
type Panel = "users"|"events"|"alerts"|"roles"|"audit";
type Action = ()=>Promise<void>;

const PERMISSION_LABELS: Record<string,string> = {
  "orders:create":"Place orders","reviews:create":"Submit reviews","orders:read":"View order records","inquiries:read":"View concierge inquiries",
};
const severityStyle:Record<string,string> = {
  info:"border-[#DCD8CE] text-[#62605A] bg-[#F7F6F2]",warning:"border-[#C7A769]/45 text-[#7B632B] bg-[#FFF9E9]",high:"border-[#B8774D]/40 text-[#8A451C] bg-[#FFF5ED]",critical:"border-[#9B4545]/45 text-[#7F2B28] bg-[#FFF1F1]",
};

export function AdminSecurityConsole() {
  const [panel,setPanel]=useState<Panel>("users");
  const [users,setUsers]=useState<UserAccount[]>([]);
  const [stats,setStats]=useState<Record<string,number>>({});
  const [events,setEvents]=useState<SecurityEvent[]>([]);
  const [audit,setAudit]=useState<AuditEntry[]>([]);
  const [roles,setRoles]=useState<Role[]>([]);
  const [query,setQuery]=useState("");
  const [userStatus,setUserStatus]=useState("");
  const [userRole,setUserRole]=useState("");
  const [severity,setSeverity]=useState("");
  const [outcome,setOutcome]=useState("");
  const [emailFilter,setEmailFilter]=useState("");
  const [ipFilter,setIpFilter]=useState("");
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [stepUpOpen,setStepUpOpen]=useState(false);
  const [stepUpCode,setStepUpCode]=useState("");
  const [pending,setPending]=useState<Action|null>(null);

  const load = useCallback(async()=>{
    setError("");
    try{
      if(panel==="users"){
        const params=new URLSearchParams();
        if(query.trim())params.set("q",query.trim());if(userStatus)params.set("status",userStatus);if(userRole)params.set("role",userRole);
        const r=await fetch(`/api/admin/users?${params}`,{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setUsers(d.users||[]);setStats(d.stats||{});
      }else if(panel==="events"||panel==="alerts"){
        const params=new URLSearchParams();if(severity)params.set("severity",severity);if(outcome)params.set("outcome",outcome);if(emailFilter.trim())params.set("email",emailFilter.trim());if(ipFilter.trim())params.set("ip",ipFilter.trim());params.set("limit","80");
        const r=await fetch(`/api/admin/security-events?${params}`,{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setEvents(d.events||[]);
      }else if(panel==="roles"){
        const r=await fetch("/api/admin/roles",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setRoles(d.roles||[]);
      }else{
        const r=await fetch("/api/admin/audit-logs?limit=100",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setAudit(d.entries||[]);
      }
    }catch(e){setError(e instanceof Error?e.message:"Unable to load administrator records.");}
  },[panel,query,userStatus,userRole,severity,outcome,emailFilter,ipFilter]);

  useEffect(()=>{
    const controller = new AbortController();
    const timer = window.setTimeout(()=>{void load()},0);
    return ()=>{controller.abort();window.clearTimeout(timer)};
  },[load]);

  const verifyStepUp=async(e:React.FormEvent)=>{
    e.preventDefault();if(!pending)return;setBusy("step-up");setError("");
    try{
      const r=await secureFetch("/api/auth/mfa/step-up",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:stepUpCode})});const d=await r.json();if(!r.ok)throw Error(d.error);
      const action=pending;setStepUpOpen(false);setStepUpCode("");setPending(null);await action();
    }catch(e){setError(e instanceof Error?e.message:"Verification failed.");}finally{setBusy("");}
  };
  const protectedAction=async(action:Action)=>{
    try{await action()}catch(e){const msg=e instanceof Error?e.message:"Action failed.";if(msg.includes("Recent MFA")){setPending(()=>action);setStepUpOpen(true);setError("");}else setError(msg);}
  };
  const changeStatus=(u:UserAccount,status:"active"|"suspended")=>protectedAction(async()=>{setBusy(`status-${u.id}`);try{const r=await secureFetch(`/api/admin/users/${u.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});const d=await r.json();if(!r.ok)throw Error(d.error);setNotice(`${u.email}: ${status}.`);await load();}finally{setBusy("")}});
  const changeRole=(u:UserAccount,role:"customer"|"support")=>protectedAction(async()=>{const r=await secureFetch(`/api/admin/users/${u.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({role})});const d=await r.json();if(!r.ok)throw Error(d.error);setNotice(`Role updated for ${u.email}.`);await load();});
  const triggerReset=(u:UserAccount)=>protectedAction(async()=>{const r=await secureFetch(`/api/admin/users/${u.id}/reset`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({})});const d=await r.json();if(!r.ok)throw Error(d.error);setNotice(`One-time password-reset email sent to ${u.email}.`);await load();});
  const revokeSessions=(u:UserAccount)=>protectedAction(async()=>{const r=await secureFetch(`/api/admin/users/${u.id}`,{method:"DELETE"});const d=await r.json();if(!r.ok)throw Error(d.error);setNotice(`All sessions revoked for ${u.email}.`);await load();});
  const updatePermissions=(role:Role,next:string[])=>protectedAction(async()=>{const r=await secureFetch(`/api/admin/roles?role=${encodeURIComponent(role.slug)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({permissions:next})});const d=await r.json();if(!r.ok)throw Error(d.error);setRoles(prev=>prev.map(x=>x.slug===role.slug?{...x,permissions:d.role.permissions}:x));setNotice(`${role.label} permissions updated.`);});

  const tabs:[Panel,string][]=[["users","Users"],["events","Authentication Logs"],["alerts","Security Monitoring"],["roles","Roles & Permissions"],["audit","Administrator Activity"]];
  const dailyActivity=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));const day=d.toDateString();return{label:d.toLocaleDateString(undefined,{weekday:"short"}),success:events.filter(e=>e.outcome==="success"&&new Date(e.createdAt).toDateString()===day).length,failure:events.filter(e=>e.outcome!=="success"&&new Date(e.createdAt).toDateString()===day).length}});
  const activityMax=Math.max(1,...dailyActivity.flatMap(d=>[d.success,d.failure]));

  return <section className="space-y-6">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E6E3DC] pb-5">
      <div><p className="text-[10px] uppercase tracking-[.18em] text-[#827F79]">Access control &amp; security forensics</p><h1 className="font-display text-3xl sm:text-4xl font-light mt-1">Identity &amp; Security</h1></div>
      <button type="button" onClick={()=>void load()} className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-[#DCD8CE] text-xs hover:border-[#141413]"><RefreshCw size={13}/>Refresh</button>
    </div>
    {error&&<p role="alert" className="p-3 bg-red-50 text-red-800 text-sm">{error}</p>}
    {notice&&<p role="status" className="p-3 bg-[#EFF5EF] text-[#294B35] text-sm">{notice}</p>}

    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {[["Registered",stats.total],["Verified",stats.verified],["Unverified",stats.pending],["Suspended",stats.suspended],["Active Sessions",stats.activeSessions],["Events",events.length]].map(([label,value])=><article key={String(label)} className="bg-white border border-[#E6E3DC] p-3"><p className="text-[10px] text-[#827F79] uppercase tracking-[.1em]">{label}</p><p className="mt-2 text-xl tabular-nums font-light">{value??"—"}</p></article>)}
    </div>

    <nav className="flex gap-5 overflow-x-auto border-b border-[#E6E3DC]" aria-label="Security console views">{tabs.map(([id,label])=><button key={id} type="button" onClick={()=>setPanel(id)} className={`whitespace-nowrap pb-3 text-xs ${panel===id?"border-b-2 border-[#141413] text-[#141413] font-medium":"text-[#78756E]"}`}>{label}</button>)}</nav>

    {panel==="users"&&<div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_160px] gap-3">
        <label className="relative"><Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#827F79]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search email, name or ID" className="w-full border border-[#DCD8CE] bg-white ps-9 pe-3 py-2.5 text-sm"/></label>
        <select aria-label="Account state" value={userStatus} onChange={e=>setUserStatus(e.target.value)} className="border border-[#DCD8CE] bg-white px-3 py-2 text-xs"><option value="">All account states</option><option value="active">Active</option><option value="pending_verification">Unverified</option><option value="suspended">Suspended</option></select>
        <select aria-label="Role" value={userRole} onChange={e=>setUserRole(e.target.value)} className="border border-[#DCD8CE] bg-white px-3 py-2 text-xs"><option value="">All roles</option><option value="customer">Customer</option><option value="support">Support</option></select>
      </div>
      <div className="bg-white border border-[#E6E3DC] divide-y divide-[#EEECE6]">
        {users.map(u=><article key={u.id} className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0"><p className="font-medium text-sm text-[#171815] truncate">{u.displayName}</p><p dir="ltr" className="text-xs text-[#63635D] truncate">{u.email} · ID {u.id}</p><p className="text-[11px] mt-1 text-[#828179]">{u.emailVerifiedAt?"Email verified":"Email unverified"} · Joined {new Date(u.createdAt).toLocaleDateString()} · {u.activeSessionCount} active sessions{u.lastLoginAt?` · Last sign-in ${new Date(u.lastLoginAt).toLocaleDateString()}`:""}</p>{u.lockedUntil&&new Date(u.lockedUntil)>new Date()&&<p className="text-[11px] text-[#9B4229] mt-1">Temporary login lock active</p>}</div>
          <div className="flex flex-wrap items-center gap-2 shrink-0"><span className={`px-2 py-1 border text-[10px] uppercase ${u.status==="active"?"text-[#31513A] border-[#C8D7C8] bg-[#F5F8F4]":"text-[#82543B] border-[#E3D6C8] bg-[#FAF7F2]"}`}>{u.status.replaceAll("_"," ")}</span><select aria-label={`Role for ${u.email}`} value={u.role} onChange={e=>void changeRole(u,e.target.value as "customer"|"support")} className="border border-[#DCD8CE] px-2 py-1.5 text-xs bg-white"><option value="customer">Customer</option><option value="support">Support</option></select><button disabled={busy===`status-${u.id}`||!u.emailVerifiedAt||u.status!=="active"} onClick={()=>void triggerReset(u)} className="px-2.5 py-1.5 border border-[#DCD8CE] text-[10px] hover:border-[#141413] disabled:opacity-40">Send reset</button><button onClick={()=>void revokeSessions(u)} disabled={!u.activeSessionCount} className="px-2.5 py-1.5 border border-[#DCD8CE] text-[10px] hover:border-[#141413] disabled:opacity-40">Revoke sessions</button><button onClick={()=>void changeStatus(u,u.status==="suspended"?"active":"suspended")} className="px-2.5 py-1.5 border border-[#A95846]/35 text-[#8B3E30] text-[10px]">{u.status==="suspended"?"Reactivate":"Suspend"}</button></div>
        </article>)}
        {users.length===0&&<p className="p-8 text-center text-sm text-[#777]">No accounts match these filters.</p>}
      </div>
    </div>}

    {(panel==="events"||panel==="alerts")&&<div className="space-y-5">
      {panel==="events"&&<div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[["Successful","success"],["Failed","failure"],["Blocked","blocked"],["Challenged","challenged"]].map(([label,out])=><button key={out} type="button" onClick={()=>setOutcome(outcome===out?"":out)} className={`p-3 border text-start text-xs ${outcome===out?"border-[#141413] bg-white":"border-[#E6E3DC] bg-white"}`}>{label}</button>)}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"><select aria-label="Severity" value={severity} onChange={e=>setSeverity(e.target.value)} className="bg-white border border-[#DCD8CE] p-2 text-xs"><option value="">All severity levels</option>{["info","warning","high","critical"].map(s=><option key={s}>{s}</option>)}</select><input value={emailFilter} onChange={e=>setEmailFilter(e.target.value)} placeholder="Filter account email" className="bg-white border border-[#DCD8CE] p-2 text-xs"/><input dir="ltr" value={ipFilter} onChange={e=>setIpFilter(e.target.value)} placeholder="Trusted IP (or unknown)" className="bg-white border border-[#DCD8CE] p-2 text-xs"/><button onClick={()=>void load()} className="bg-[#141413] text-white p-2 text-xs">Apply filters</button></div>
      {panel==="alerts"&&<div className="grid grid-cols-1 lg:grid-cols-3 gap-3">{[["High & critical","high"],["Blocked activity","blocked"],["Challenged MFA","challenged"]].map(([label,filter])=><button type="button" key={filter} onClick={()=>{if(filter==="high")setSeverity("high");else if(filter==="blocked")setOutcome("blocked");else setOutcome("challenged");void load()}} className="bg-white border border-[#E6E3DC] p-3 text-xs text-start"><ShieldAlert size={14} className="inline me-2 text-[#B38C46]"/>{label}</button>)}</div>}
      <div className="bg-white border border-[#E6E3DC] divide-y divide-[#EEECE6]">{events.map(ev=><article key={ev.id} className="p-4 grid grid-cols-1 md:grid-cols-[145px_1fr] gap-3"><div><span className={`px-2 py-1 border text-[10px] uppercase ${severityStyle[ev.severity]||severityStyle.info}`}>{ev.severity}</span><p className="mt-2 text-[11px] text-[#818078]">{new Date(ev.createdAt).toLocaleString()}</p></div><div><p className="font-medium text-sm">{ev.eventType.replaceAll("."," · ")}</p><p className="mt-1 text-xs text-[#65655D]">{ev.reason}</p><p className="mt-2 text-[10px] text-[#919087]">{ev.email||"Unknown account"} · <span dir="ltr">{ev.ipAddress||"unknown"}</span> · {ev.method} {ev.path}</p></div></article>)}{events.length===0&&<p className="p-8 text-sm text-center text-[#777]">No matching security events.</p>}</div>
      <div className="bg-white border border-[#E6E3DC] p-4"><h2 className="text-xs font-medium mb-3">Authentication activity · last 7 days</h2><div className="flex items-end gap-2 h-28">{dailyActivity.map((d,i)=><div key={i} className="flex-1 flex flex-col items-center gap-1 min-w-0"><div className="flex items-end gap-0.5 h-16"><span title={`${d.success} successful events`} className="w-2 bg-[#3D6048]" style={{height:`${Math.max(2,d.success/activityMax*60)}px`}}/><span title={`${d.failure} failed events`} className="w-2 bg-[#A6603D]" style={{height:`${Math.max(2,d.failure/activityMax*60)}px`}}/></div><span className="text-[9px] text-[#888] truncate">{d.label}</span></div>)}</div><div className="text-[10px] text-[#888]"><span className="inline-block w-2 h-2 bg-[#3D6048] me-1"/>success <span className="inline-block w-2 h-2 bg-[#A6603D] ms-3 me-1"/>failed / blocked</div></div>
    </div>}

    {panel==="roles"&&<div className="grid grid-cols-1 md:grid-cols-2 gap-4">{roles.map(role=><article key={role.slug} className="bg-white border border-[#E6E3DC] p-5"><div className="flex items-start justify-between gap-2"><div><h2 className="font-medium">{role.label}</h2><p className="text-xs text-[#888]">{role.memberCount} accounts · {role.isSystem?"System role":"Custom role"}</p></div><span className="font-mono text-[10px] text-[#666]">{role.slug}</span></div><div className="mt-4 space-y-2">{Object.entries(PERMISSION_LABELS).map(([permission,label])=>{const max=permission==="orders:create"||permission==="reviews:create"?role.slug==="customer":role.slug==="support";const checked=role.permissions.includes(permission);return <label key={permission} className={`flex gap-2 items-center text-xs ${max?"":"opacity-45"}`}><input type="checkbox" checked={checked} disabled={!max} onChange={e=>void updatePermissions(role,e.target.checked?[...role.permissions,permission]:role.permissions.filter(x=>x!==permission))}/>{label}</label>})}</div><p className="text-[10px] text-[#8A6A3A] mt-4">Administrative access belongs to the separate, MFA-protected owner principal and cannot be assigned to customer accounts.</p></article>)}</div>}

    {panel==="audit"&&<div className="bg-white border border-[#E6E3DC] divide-y divide-[#EEECE6]">{audit.map(row=><article key={row.id} className="p-4"><div className="flex flex-col sm:flex-row sm:justify-between gap-1"><p className="font-medium text-sm">{row.action.replaceAll("."," · ")}</p><time className="text-[11px] text-[#888]">{new Date(row.createdAt).toLocaleString()}</time></div><p className="mt-1 text-xs text-[#5A5854]">{row.summary}</p><p className="mt-1 text-[10px] text-[#96948B]">{row.actor} · {row.entityType} {row.entityId}</p></article>)}{audit.length===0&&<p className="p-8 text-center text-sm text-[#777]">No audit events found.</p>}</div>}

    {stepUpOpen&&<div className="fixed inset-0 z-[120] bg-[#141413]/50 flex items-center justify-center p-4"><form onSubmit={verifyStepUp} className="w-full max-w-sm bg-white border border-[#DCD8CE] p-6 space-y-4"><h2 className="font-display text-2xl">Verify it’s you</h2><p className="text-xs text-[#67665F]">This sensitive action requires a fresh authenticator check.</p><input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} dir="ltr" value={stepUpCode} onChange={e=>setStepUpCode(e.target.value.replace(/\D/g,""))} placeholder="000000" className="w-full border p-3 font-mono"/>{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}<div className="flex gap-2"><button disabled={busy==="step-up"} className="flex-1 bg-[#141413] text-white py-2.5 text-xs">{busy==="step-up"?<Loader2 className="mx-auto animate-spin"/>:"Verify & continue"}</button><button type="button" onClick={()=>{setStepUpOpen(false);setPending(null);setStepUpCode("")}} className="px-4 border py-2.5 text-xs">Cancel</button></div></form></div>}
  </section>;
}
