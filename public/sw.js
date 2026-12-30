const CACHE="dsa-sprint-pwa-v7";
const SHELL=["./","./index.html","./manifest.webmanifest","./icons/icon.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==location.origin)return;
 const networkFirst=e.request.mode==="navigate"||["script","style"].includes(e.request.destination);
 e.respondWith((networkFirst?fetch(e.request).then(r=>{
  if(r.ok)caches.open(CACHE).then(cache=>cache.put(e.request,r.clone()));
  return r;
 }).catch(()=>caches.match(e.request)):caches.match(e.request).then(c=>c||fetch(e.request).then(r=>{
  if(r.ok)caches.open(CACHE).then(cache=>cache.put(e.request,r.clone()));
  return r;
 }))).catch(()=>caches.match("./index.html")));
});
