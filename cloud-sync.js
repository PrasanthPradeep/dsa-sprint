(() => {
"use strict";
const FILE_PREFIX="dsa-sprint-progress-";
const STORAGE_KEY="dsa-sprint-problems-v2";
const META_KEY="dsa-sprint-cloud-meta-v1";
const PLAN_STORAGE_KEY="dsa-sprint-hours-per-day-v1";
const PLAN_META_KEY="dsa-sprint-plan-meta-v1";
const DEVICE_KEY="dsa-sprint-device-id-v1";
const TOKEN_KEY="dsa-sprint-google-token-v1";
const AUTH_KEY="dsa-sprint-google-authorized-v1";
const SCOPE="https://www.googleapis.com/auth/drive.appdata";
const API="https://www.googleapis.com/drive/v3";
const UPLOAD="https://www.googleapis.com/upload/drive/v3";
const el={
 state:document.getElementById("cloudState"),
 message:document.getElementById("cloudMessage"),
 connect:document.getElementById("connectGoogleBtn"),
 sync:document.getElementById("syncNowBtn"),
 disconnect:document.getElementById("disconnectGoogleBtn"),
 indicator:document.getElementById("driveStatusIndicator"),
 indicatorLabel:document.getElementById("driveStatusLabel")
};
let accessToken=null, tokenClient=null, ownFileId=null, timer=null, autoRetryTimer=null, autoRetryAttempt=0, syncing=false, authPending=false, lastSynced=null;
const getMeta=()=>{try{return JSON.parse(localStorage.getItem(META_KEY)||"{}")}catch(_){return {}}};
const setMeta=v=>localStorage.setItem(META_KEY,JSON.stringify(v));
const getPlanMeta=()=>{try{return JSON.parse(localStorage.getItem(PLAN_META_KEY)||"{}")}catch(_){return {}}};
const setPlanMeta=v=>localStorage.setItem(PLAN_META_KEY,JSON.stringify(v));
const getPlan=()=>({dailyHours:Number(window.DSASprintPlan?.get?.()||localStorage.getItem(PLAN_STORAGE_KEY))||1,...getPlanMeta()});
let deviceId=localStorage.getItem(DEVICE_KEY);
if(!deviceId){deviceId=(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2));localStorage.setItem(DEVICE_KEY,deviceId);}

function status(label,message,kind=""){
 el.state.textContent=label;el.state.className="cloud-state"+(kind?" "+kind:"");if(message)el.message.textContent=message;
 if(el.indicator){const syncingNow=kind==="syncing",connected=kind==="connected";const indicatorText=syncingNow?"Google Drive syncing…":connected?"Google Drive connected":"Google Drive not connected";el.indicator.classList.toggle("connected",connected);el.indicator.classList.toggle("syncing",syncingNow);el.indicator.title=indicatorText;el.indicator.setAttribute("aria-label",indicatorText);if(el.indicatorLabel)el.indicatorLabel.textContent=indicatorText;}
 el.connect.disabled=authPending||syncing;el.sync.disabled=!accessToken||syncing;el.disconnect.disabled=!accessToken||syncing;el.connect.style.display=accessToken?"none":"";
}
function config(){
 const id=window.DSA_SPRINT_CONFIG?.googleClientId;
 if(!id||id.includes("YOUR_GOOGLE_"))throw Error("Add your Google OAuth Web client ID to config.js. Follow README.md.");
 if(!window.google?.accounts?.oauth2)throw Error("Google sign-in did not load. Check your internet connection.");
 return id;
}
function authorize(options={}){
 return new Promise((resolve,reject)=>{
  authPending=true;status("Connecting…","Waiting for Google authorization.","syncing");
  tokenClient=google.accounts.oauth2.initTokenClient({
   client_id:config(),scope:SCOPE,include_granted_scopes:true,
   callback:r=>{authPending=false;if(r?.access_token){accessToken=r.access_token;localStorage.setItem(TOKEN_KEY,accessToken);localStorage.setItem(AUTH_KEY,"1");resolve()}else{status("Local only","Google authorization was not completed.");reject(Error(r?.error_description||"Authorization failed."));}},
   error_callback:e=>{authPending=false;status("Local only","Google authorization was cancelled or blocked.");reject(Error(e?.message||"Authorization failed."));}
  });
  tokenClient.requestAccessToken(options.silent?{prompt:"none"}:undefined);
 });
}
async function silentlyReconnect(){
 try{await authorize({silent:true});return true}
 catch(_){return false}
}
async function request(url,options={}){
 if(!accessToken)throw Error("Connect Google Drive first.");
 const headers=new Headers(options.headers||{});headers.set("Authorization","Bearer "+accessToken);
 const r=await fetch(url,{...options,headers});
 if(!r.ok){
  let message="";try{message=(await r.json()).error?.message||""}catch(_){}
  if(r.status===401){accessToken=null;localStorage.removeItem(TOKEN_KEY);status("Reconnect needed","Your Google authorization expired. Connect Google Drive again.");}
  throw Error("Google Drive error "+r.status+(message?": "+message:""));
 }
 return r;
}
async function listProgressFiles(){
 const q=encodeURIComponent("name contains '"+FILE_PREFIX+"' and trashed=false");
 const r=await request(API+"/files?spaces=appDataFolder&q="+q+"&pageSize=100&fields=nextPageToken,files(id,name,modifiedTime,version)");
 const data=await r.json();
 const files=(data.files||[]).filter(f=>f.name&&f.name.startsWith(FILE_PREFIX));
 return files;
}
async function readRemoteFiles(files){
 const snapshots=await Promise.all(files.map(async f=>{
  const response=await request(API+"/files/"+encodeURIComponent(f.id)+"?alt=media");
  const data=await response.json();
  if(data?.schemaVersion!==1||!data.progress||typeof data.progress!=="object")
    throw Error("A DSA Sprint cloud backup has an unsupported format. Local progress was left untouched.");
  return data;
 }));
 return snapshots;
}
async function writeOwnFile(payload){
 const name=FILE_PREFIX+deviceId+".json";
 const metadata={name,mimeType:"application/json"};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
 const makeForm=()=>{const form=new FormData();form.append("metadata",new Blob([JSON.stringify(metadata)],{type:"application/json"}));form.append("file",blob);return form;};
 if(!ownFileId){
  const files=await listProgressFiles();
  ownFileId=files.find(f=>f.name===name)?.id||null;
 }
 if(ownFileId){
  const r=await request(UPLOAD+"/files/"+encodeURIComponent(ownFileId)+"?uploadType=multipart&fields=id,name,modifiedTime,version",{method:"PATCH",body:makeForm()});
  return r.json();
 }
 metadata.parents=["appDataFolder"];
 const form=makeForm();
 // Rebuild metadata with appDataFolder as parent for file creation.
 form.set("metadata",new Blob([JSON.stringify(metadata)],{type:"application/json"}));
 const r=await request(UPLOAD+"/files?uploadType=multipart&fields=id,name,modifiedTime,version",{method:"POST",body:form});
 const created=await r.json();ownFileId=created.id;return created;
}
function entries(progress,meta){
 const result={};
 for(const [key,value] of Object.entries(progress||{})){
  result[key]={done:!!value,updatedAt:Number(meta[key]?.updatedAt||0),deviceId:String(meta[key]?.deviceId||"")};
 }
 return result;
}
function merge(localProgress,localMeta,remote){
 const a=entries(localProgress,localMeta),b=remote?.progress||{},out={},meta={};
 for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
  const x=a[key],y=b[key];let winner;
  if(!x)winner=y;else if(!y)winner=x;
  else if(Number(x.updatedAt||0)!==Number(y.updatedAt||0))winner=Number(x.updatedAt||0)>Number(y.updatedAt||0)?x:y;
  else winner=String(x.deviceId||"").localeCompare(String(y.deviceId||""))>=0?x:y;
  out[key]=!!winner.done;meta[key]={updatedAt:Number(winner.updatedAt||0),deviceId:String(winner.deviceId||"")};
 }
 return {progress:out,meta};
}
function mergePlan(localPlan,remotePlan){
 const x=localPlan||{dailyHours:1,updatedAt:0,deviceId:""},y=remotePlan;
 if(!y||!Number(y.dailyHours))return x;
 if(Number(x.updatedAt||0)!==Number(y.updatedAt||0))return Number(x.updatedAt||0)>Number(y.updatedAt||0)?x:y;
 return String(x.deviceId||"").localeCompare(String(y.deviceId||""))>=0?x:y;
}
const payload=(p,m,plan)=>({schemaVersion:1,app:"DSA Sprint",updatedAt:new Date().toISOString(),progress:entries(p,m),settings:{dailyHours:plan.dailyHours,updatedAt:Number(plan.updatedAt||0),deviceId:String(plan.deviceId||"")}});
async function mergeAllCloudSnapshots(localProgress,localMeta,localPlan){
 const files=await listProgressFiles();
 const snapshots=await readRemoteFiles(files);
 let merged={progress:localProgress,meta:localMeta,plan:localPlan};
 for(const snapshot of snapshots){
  const mergedProgress=merge(merged.progress,merged.meta,{progress:snapshot.progress});
  merged={...mergedProgress,plan:mergePlan(merged.plan,snapshot.settings)};
 }
 return merged;
}
function applyPlan(plan){
 localStorage.setItem(PLAN_STORAGE_KEY,String(plan.dailyHours));setPlanMeta({updatedAt:Number(plan.updatedAt||0),deviceId:String(plan.deviceId||"")});
 if(window.DSASprintPlan?.replace)window.DSASprintPlan.replace(plan.dailyHours);
}
async function sync(){
 if(syncing)return;if(!accessToken)throw Error("Connect Google Drive first.");
 syncing=true;status("Syncing…","Merging progress snapshots from your Google Drive.","syncing");
 try{
  let merged=await mergeAllCloudSnapshots(window.DSASprintProgress.get(),getMeta(),getPlan());
  localStorage.setItem(STORAGE_KEY,JSON.stringify(merged.progress));setMeta(merged.meta);window.DSASprintProgress.replace(merged.progress);
  applyPlan(merged.plan);await writeOwnFile(payload(merged.progress,merged.meta,merged.plan));

  // Device-specific files avoid cross-device write collisions. Re-read after upload
  // so this device can immediately incorporate snapshots that arrived during sync.
  merged=await mergeAllCloudSnapshots(window.DSASprintProgress.get(),getMeta(),getPlan());
  const current=window.DSASprintProgress.get();
  const currentPlan=getPlan();
  if(JSON.stringify(merged.progress)!==JSON.stringify(current)||merged.plan.dailyHours!==currentPlan.dailyHours){
   localStorage.setItem(STORAGE_KEY,JSON.stringify(merged.progress));setMeta(merged.meta);window.DSASprintProgress.replace(merged.progress);
   applyPlan(merged.plan);await writeOwnFile(payload(merged.progress,merged.meta,merged.plan));
  }

  lastSynced=new Date();
  status("Synced","Progress backed up to your Google Drive app-data folder · "+lastSynced.toLocaleTimeString(),"connected");
 }finally{
  syncing=false;
  if(accessToken)status("Google Drive connected",lastSynced?"Last synced: "+lastSynced.toLocaleString():"Google Drive connected.","connected");
  else status("Reconnect needed","Your local progress is still saved on this device.");
 }
}
function schedule(){if(!accessToken)return;clearTimeout(timer);timer=setTimeout(()=>sync().catch(e=>status("Sync issue",e.message+" Your local progress is still saved.","syncing")),1600);}
function clearAutoRetry(){clearTimeout(autoRetryTimer);autoRetryTimer=null;autoRetryAttempt=0;}
function scheduleAutoRetry(){
 if(autoRetryTimer||(!accessToken&&!localStorage.getItem(AUTH_KEY))||navigator.onLine===false)return;
 const delay=Math.min(60000,2000*Math.pow(2,autoRetryAttempt++));
 autoRetryTimer=setTimeout(()=>{autoRetryTimer=null;autoConnectAndSync()},delay);
}
async function connect(){
 try{await authorize();status("Connected","Merging local progress with your cloud backup.","connected");await sync();clearAutoRetry();}
 catch(e){status("Local only",e.message);}
}
function disconnect(){
 clearTimeout(timer);clearAutoRetry();if(accessToken&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(accessToken,()=>{});
 accessToken=null;ownFileId=null;lastSynced=null;localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(AUTH_KEY);status("Local only","Google Drive disconnected. Your local progress remains on this device.");
}
function onLocalChange(key){
 const meta=getMeta();meta[key]={updatedAt:Date.now(),deviceId};setMeta(meta);schedule();
}
function onPlanChange(hours){
 setPlanMeta({updatedAt:Date.now(),deviceId});schedule();
}
el.connect.addEventListener("click",connect);
el.sync.addEventListener("click",()=>sync().catch(e=>status("Sync issue",e.message+" Local progress is safe.","syncing")));
el.disconnect.addEventListener("click",disconnect);
async function autoConnectAndSync(){
 if(syncing||authPending){scheduleAutoRetry();return;}
 const savedToken=localStorage.getItem(TOKEN_KEY);
 if(savedToken)accessToken=savedToken;
 if(!accessToken){
  if(!localStorage.getItem(AUTH_KEY)){
   status("Local only","Your progress is saved on this device. Connect Google Drive to back it up.");
   return;
  }
  status("Connecting…","Restoring Google Drive connection and syncing your progress.","syncing");
  if(!await waitForGoogle()){
   status("Reconnect needed","Google sign-in is still loading. Your local progress is still saved on this device.");
   scheduleAutoRetry();
   return;
  }
  if(!await silentlyReconnect()){
   status("Reconnect needed","Google authorization needs attention. Your local progress is still saved on this device.");
   scheduleAutoRetry();
   return;
  }
 }
 status("Connecting…","Restoring Google Drive connection and syncing your progress.","syncing");
 try{await sync()}
 catch(e){
  if(await waitForGoogle()&&await silentlyReconnect()){
   try{await sync();clearAutoRetry();return}catch(retryError){e=retryError}
  }
  status("Reconnect needed",e.message+" Your local progress is still saved on this device.");
  scheduleAutoRetry();
  return;
 }
 clearAutoRetry();
}
function waitForGoogle(timeout=6000){
 if(window.google?.accounts?.oauth2)return Promise.resolve(true);
 return new Promise(resolve=>{
  const started=Date.now();
  const check=()=>{if(window.google?.accounts?.oauth2)return resolve(true);if(Date.now()-started>=timeout)return resolve(false);setTimeout(check,100)};
  check();
 });
}
window.addEventListener("online",autoConnectAndSync);
window.addEventListener("focus",autoConnectAndSync);
window.addEventListener("pageshow",autoConnectAndSync);
window.addEventListener("load",()=>{
 autoConnectAndSync();
 // Give the browser a moment to finish restoring network and Google sign-in
 // state when a PWA is launched from its app icon.
 setTimeout(autoConnectAndSync,1000);
});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")autoConnectAndSync()});
window.DSASprintCloud={onLocalChange,onPlanChange,syncNow:sync,disconnect};
autoConnectAndSync();
})();
