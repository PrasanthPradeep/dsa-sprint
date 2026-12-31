(() => {
"use strict";

// Drive stores one snapshot per device. Sync is serialized, local changes are
// debounced, and remote files are polled only when their Drive version changes.
const FILE_PREFIX="dsa-sprint-progress-";
const STORAGE_KEY="dsa-sprint-problems-v2";
const META_KEY="dsa-sprint-cloud-meta-v1";
const PLAN_STORAGE_KEY="dsa-sprint-hours-per-day-v1";
const PLAN_START_DATE_KEY="dsa-sprint-challenge-start-date-v1";
const PLAN_END_DATE_KEY="dsa-sprint-challenge-end-date-v1";
const PLAN_META_KEY="dsa-sprint-plan-meta-v1";
const DEVICE_KEY="dsa-sprint-device-id-v1";
const TOKEN_KEY="dsa-sprint-google-token-v1";
const AUTH_KEY="dsa-sprint-google-authorized-v1";
const SCOPE="https://www.googleapis.com/auth/drive.appdata";
const API="https://www.googleapis.com/drive/v3";
const UPLOAD="https://www.googleapis.com/upload/drive/v3";
const POLL_INTERVAL=60_000;
const DEBOUNCE_DELAY=1_600;
const el={
 state:document.getElementById("cloudState"),message:document.getElementById("cloudMessage"),
 connect:document.getElementById("connectGoogleBtn"),sync:document.getElementById("syncNowBtn"),
 disconnect:document.getElementById("disconnectGoogleBtn"),indicator:document.getElementById("driveStatusIndicator"),indicatorLabel:document.getElementById("driveStatusLabel")
};
let accessToken=null,tokenClient=null,ownFileId=null,syncPromise=null,debounceTimer=null,pollTimer=null,retryTimer=null;
let localRevision=0,syncedRevision=0,remoteSignature="",lastSynced=null;
let deviceId=localStorage.getItem(DEVICE_KEY);
if(!deviceId){deviceId=crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);localStorage.setItem(DEVICE_KEY,deviceId);}

const readJson=(key,fallback={})=>{try{return JSON.parse(localStorage.getItem(key)||JSON.stringify(fallback))}catch(_){return fallback}};
const getMeta=()=>readJson(META_KEY),setMeta=value=>localStorage.setItem(META_KEY,JSON.stringify(value));
const getPlanMeta=()=>readJson(PLAN_META_KEY),setPlanMeta=value=>localStorage.setItem(PLAN_META_KEY,JSON.stringify(value));
const getPlan=()=>({dailyHours:Number(window.DSASprintPlan?.get?.()||localStorage.getItem(PLAN_STORAGE_KEY))||1,startDate:window.DSASprintPlan?.getStartDate?.()||localStorage.getItem(PLAN_START_DATE_KEY)||"",endDate:window.DSASprintPlan?.getEndDate?.()||localStorage.getItem(PLAN_END_DATE_KEY)||"",...getPlanMeta()});
const isDirty=()=>localRevision!==syncedRevision;

function status(label,message,kind=""){
 el.state.textContent=label;el.state.className="cloud-state"+(kind?" "+kind:"");if(message)el.message.textContent=message;
 if(el.indicator){const syncing=kind==="syncing",connected=kind==="connected";const text=syncing?"Google Drive syncing…":connected?"Google Drive connected":"Google Drive not connected";el.indicator.classList.toggle("connected",connected);el.indicator.classList.toggle("syncing",syncing);el.indicator.title=text;el.indicator.setAttribute("aria-label",text);if(el.indicatorLabel)el.indicatorLabel.textContent=text;}
 el.connect.disabled=!!syncPromise;el.sync.disabled=!accessToken||!!syncPromise;el.disconnect.disabled=!accessToken||!!syncPromise;el.connect.style.display=accessToken?"none":"";
}
function config(){
 const id=window.DSA_SPRINT_CONFIG?.googleClientId;
 if(!id||id.includes("YOUR_GOOGLE_"))throw Error("Add your Google OAuth Web client ID to config.js. Follow README.md.");
 if(!window.google?.accounts?.oauth2)throw Error("Google sign-in did not load. Check your internet connection.");
 return id;
}
function authorize({silent=false}={}){
 return new Promise((resolve,reject)=>{
  tokenClient=google.accounts.oauth2.initTokenClient({client_id:config(),scope:SCOPE,include_granted_scopes:true,
   callback:response=>{if(response?.access_token){accessToken=response.access_token;localStorage.setItem(TOKEN_KEY,accessToken);localStorage.setItem(AUTH_KEY,"1");resolve()}else reject(Error(response?.error_description||"Authorization failed."));},
   error_callback:error=>reject(Error(error?.message||"Authorization failed."))});
  tokenClient.requestAccessToken(silent?{prompt:"none"}:undefined);
 });
}
function waitForGoogle(timeout=6_000){
 if(window.google?.accounts?.oauth2)return Promise.resolve(true);
 return new Promise(resolve=>{const started=Date.now();const check=()=>{if(window.google?.accounts?.oauth2)return resolve(true);if(Date.now()-started>=timeout)return resolve(false);setTimeout(check,100)};check()});
}
async function restoreConnection(){
 const savedToken=localStorage.getItem(TOKEN_KEY);if(savedToken){accessToken=savedToken;return true;}
 if(!localStorage.getItem(AUTH_KEY))return false;
 if(!await waitForGoogle())throw Error("Google sign-in is still loading.");
 await authorize({silent:true});return true;
}
async function request(url,options={}){
 if(!accessToken)throw Error("Connect Google Drive first.");
 const headers=new Headers(options.headers||{});headers.set("Authorization","Bearer "+accessToken);
 const response=await fetch(url,{...options,headers});
 if(response.ok)return response;
 let message="";try{message=(await response.json()).error?.message||""}catch(_){ }
 const error=Error("Google Drive error "+response.status+(message?": "+message:""));
 if(response.status===401){accessToken=null;localStorage.removeItem(TOKEN_KEY);error.authExpired=true;}
 throw error;
}
async function listProgressFiles(){
 const query=encodeURIComponent("name contains '"+FILE_PREFIX+"' and trashed=false");
 const response=await request(API+"/files?spaces=appDataFolder&q="+query+"&pageSize=100&fields=nextPageToken,files(id,name,modifiedTime,version)");
 const data=await response.json();return(data.files||[]).filter(file=>file.name?.startsWith(FILE_PREFIX));
}
async function readRemoteFiles(files){
 return Promise.all(files.map(async file=>{
  const response=await request(API+"/files/"+encodeURIComponent(file.id)+"?alt=media"),data=await response.json();
  if(data?.schemaVersion!==1||!data.progress||typeof data.progress!=="object")throw Error("A DSA Sprint cloud backup has an unsupported format. Local progress was left untouched.");
  return data;
 }));
}
function filesSignature(files){return files.map(file=>file.id+":"+(file.version||file.modifiedTime||"")).sort().join("|");}
async function writeOwnFile(data){
 const name=FILE_PREFIX+deviceId+".json",metadata={name,mimeType:"application/json"};
 const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
 const form=()=>{const value=new FormData();value.append("metadata",new Blob([JSON.stringify(metadata)],{type:"application/json"}));value.append("file",blob);return value;};
 if(!ownFileId){const files=await listProgressFiles();ownFileId=files.find(file=>file.name===name)?.id||null;}
 if(ownFileId)return(await request(UPLOAD+"/files/"+encodeURIComponent(ownFileId)+"?uploadType=multipart&fields=id,name,modifiedTime,version",{method:"PATCH",body:form()})).json();
 metadata.parents=["appDataFolder"];
 const create=form();create.set("metadata",new Blob([JSON.stringify(metadata)],{type:"application/json"}));
 const created=await(await request(UPLOAD+"/files?uploadType=multipart&fields=id,name,modifiedTime,version",{method:"POST",body:create})).json();ownFileId=created.id;return created;
}
function entries(progress,meta){
 const result={};for(const [key,value] of Object.entries(progress||{}))result[key]={done:!!value,updatedAt:Number(meta[key]?.updatedAt||0),deviceId:String(meta[key]?.deviceId||"")};return result;
}
function mergeProgress(localProgress,localMeta,remote){
 const local=entries(localProgress,localMeta),cloud=remote?.progress||{},progress={},meta={};
 for(const key of new Set([...Object.keys(local),...Object.keys(cloud)])){
  const left=local[key],right=cloud[key];let winner;
  if(!left)winner=right;else if(!right)winner=left;else if(Number(left.updatedAt||0)!==Number(right.updatedAt||0))winner=Number(left.updatedAt||0)>Number(right.updatedAt||0)?left:right;else winner=String(left.deviceId||"").localeCompare(String(right.deviceId||""))>=0?left:right;
  progress[key]=!!winner.done;meta[key]={updatedAt:Number(winner.updatedAt||0),deviceId:String(winner.deviceId||"")};
 }
 return{progress,meta};
}
function mergePlan(localPlan,remotePlan){
 const left={dailyHours:1,startDate:"",endDate:"",updatedAt:0,deviceId:"",...(localPlan||{})},right={...left,...(remotePlan||{})};
 if(!remotePlan||!Number(remotePlan.dailyHours))return left;
 if(Number(left.updatedAt||0)!==Number(right.updatedAt||0))return Number(left.updatedAt||0)>Number(right.updatedAt||0)?left:right;
 return String(left.deviceId||"").localeCompare(String(right.deviceId||""))>=0?left:right;
}
function makePayload(progress,meta,plan){return{schemaVersion:1,app:"DSA Sprint",updatedAt:new Date().toISOString(),progress:entries(progress,meta),settings:{dailyHours:plan.dailyHours,startDate:plan.startDate||"",endDate:plan.endDate||"",updatedAt:Number(plan.updatedAt||0),deviceId:String(plan.deviceId||"")}};}
function applyState(state){
 localStorage.setItem(STORAGE_KEY,JSON.stringify(state.progress));setMeta(state.meta);window.DSASprintProgress.replace(state.progress);
 localStorage.setItem(PLAN_STORAGE_KEY,String(state.plan.dailyHours));localStorage.setItem(PLAN_START_DATE_KEY,state.plan.startDate||localStorage.getItem(PLAN_START_DATE_KEY)||"");localStorage.setItem(PLAN_END_DATE_KEY,state.plan.endDate||localStorage.getItem(PLAN_END_DATE_KEY)||"");setPlanMeta({updatedAt:Number(state.plan.updatedAt||0),deviceId:String(state.plan.deviceId||"")});window.DSASprintPlan?.replace?.(state.plan.dailyHours,state.plan.startDate,state.plan.endDate);
}
async function performSync(force=false){
 if(!accessToken)throw Error("Connect Google Drive first.");
 const localProgress=window.DSASprintProgress.get(),localMeta=getMeta(),localPlan=getPlan();
 const files=await listProgressFiles(),signature=filesSignature(files);
 if(!force&&!isDirty()&&signature===remoteSignature){lastSynced=new Date();return false;}
 const snapshots=await readRemoteFiles(files);let merged={progress:localProgress,meta:localMeta,plan:localPlan};
 for(const snapshot of snapshots){const progressState=mergeProgress(merged.progress,merged.meta,snapshot);merged={...progressState,plan:mergePlan(merged.plan,snapshot.settings)};}
 const stateChanged=JSON.stringify(merged.progress)!==JSON.stringify(localProgress)||merged.plan.dailyHours!==localPlan.dailyHours||merged.plan.startDate!==localPlan.startDate||merged.plan.endDate!==localPlan.endDate;
 const shouldWrite=force||isDirty()||stateChanged;
 if(stateChanged)applyState(merged);
 if(shouldWrite){await writeOwnFile(makePayload(merged.progress,merged.meta,merged.plan));if(localRevision===syncedRevision||!isDirty())syncedRevision=localRevision;}
 remoteSignature=signature;lastSynced=new Date();return stateChanged||shouldWrite;
}
async function syncNow({force=false}={}){
 if(syncPromise)return syncPromise;
 syncPromise=(async()=>{
  status("Syncing…","Checking your Google Drive progress.","syncing");
  try{return await performSync(force)}catch(error){
   if(error.authExpired&&await waitForGoogle()){try{await authorize({silent:true});return await performSync(true)}catch(_){ }}
   throw error;
  }
 })();
 try{return await syncPromise}
 finally{syncPromise=null;if(accessToken)status("Google Drive connected",lastSynced?"Last synced: "+lastSynced.toLocaleString():"Google Drive connected.","connected");else status("Reconnect needed","Your local progress is still saved on this device.");}
}
function showError(error){status("Sync issue",error.message+" Your local progress is still saved on this device.");}
// Retry transient Drive/network failures while a token is still available.
// An expired token is removed by request(); retrying from AUTH_KEY alone would
// repeatedly invoke silent OAuth and can keep reopening Google's account flow.
function scheduleRetry(){clearTimeout(retryTimer);if(localStorage.getItem(TOKEN_KEY))retryTimer=setTimeout(()=>connectAndSync(false),5_000);}
function scheduleLocalSync(){clearTimeout(debounceTimer);debounceTimer=setTimeout(()=>syncNow({force:true}).catch(error=>{showError(error);scheduleRetry()}),DEBOUNCE_DELAY);}
function markLocalChange(){localRevision++;scheduleLocalSync();}
function onLocalChange(key){const meta=getMeta();meta[key]={updatedAt:Date.now(),deviceId};setMeta(meta);markLocalChange();}
function onPlanChange(){setPlanMeta({updatedAt:Date.now(),deviceId});markLocalChange();}
function startPolling(){clearInterval(pollTimer);pollTimer=setInterval(()=>{if(accessToken)syncNow().catch(error=>{showError(error);scheduleRetry()})},POLL_INTERVAL);}
async function connectAndSync(force){
 try{if(!await restoreConnection()){status("Local only","Your progress is saved on this device. Connect Google Drive to back it up.");return false;}await syncNow({force});startPolling();clearTimeout(retryTimer);return true}
 catch(error){showError(error);scheduleRetry();return false;}
}
async function connect(){try{await authorize();await syncNow({force:true});startPolling();clearTimeout(retryTimer)}catch(error){status("Local only",error.message)}}
function disconnect(){
 clearTimeout(debounceTimer);clearTimeout(retryTimer);clearInterval(pollTimer);if(accessToken&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(accessToken,()=>{});
 accessToken=null;ownFileId=null;remoteSignature="";lastSynced=null;localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(AUTH_KEY);status("Local only","Google Drive disconnected. Your local progress remains on this device.");
}
el.connect.addEventListener("click",connect);
el.sync.addEventListener("click",()=>syncNow({force:true}).catch(showError));
el.disconnect.addEventListener("click",disconnect);
window.addEventListener("online",()=>connectAndSync(false));
window.DSASprintCloud={onLocalChange,onPlanChange,syncNow:()=>syncNow({force:true}),disconnect};
connectAndSync(true);
})();
