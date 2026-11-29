// Studio-App: macht die Seite installierbar. Holt die Seite immer frisch aus dem Netz,
// nur ohne Verbindung kommt die zuletzt geladene Version. Uploads, Webhooks und
// Verbindungen werden nicht angefasst.
const C='studio-v1';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./index.html'])).catch(()=>{}));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||r.mode!=='navigate'||new URL(r.url).origin!==location.origin) return;
  const isIdx=/\/(index\.html)?$/.test(new URL(r.url).pathname);
  e.respondWith(fetch(r).then(res=>{ if(res.ok&&isIdx){const cp=res.clone();caches.open(C).then(c=>c.put('./index.html',cp));} return res; })
    .catch(()=>isIdx?caches.match('./index.html').then(m=>m||Response.error()):Response.error()));
});
