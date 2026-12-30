const ROOT=new URL('./',self.location.href);
const CACHE='etu-git-only-b8373221fd742909-'+ROOT.pathname+'-1';
const files=['','index.html','manifest.webmanifest','icon-192.png','icon-512.png'].map(x=>new URL(x,ROOT).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);for(const path of files){const r=await fetch(path,{cache:'reload'});if(!r.ok)throw Error('cache failed');await c.put(path,r)}await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);u.search='';u.hash='';
 if(e.request.method!=='GET'||!files.includes(u.href))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(u.href)||await fetch(e.request)})());
});
// update 1798619508
