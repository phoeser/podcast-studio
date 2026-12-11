/* Podcast- & Meeting-Studio – gemeinsamer Kern für index.html und nicole.html (Konfiguration über window.STUDIO_CFG) */
/* ================= Konfiguration ================= */
const UPLOAD_URL = 'https://hook.eu2.make.com/kvwsz19q0p0iqdtlbna0xo5vq6g30lqp';
const CFG = Object.assign({ brand:'bk', forceMeeting:false, meetingUpload:'https://hook.eu2.make.com/yjdg65c5cy574iaohc4oxtxkgjgp53uv', summaryUrl:'https://hook.eu2.make.com/jt4yqrbj6sb9z8cr9xbnk24euogryb5i', folgeUrl:'https://hook.eu2.make.com/rq7ugb8tcvj6vhjeu3qcao2yw17d8wai', room:'Studio', art:'das', hostWord:'Host' }, window.STUDIO_CFG||{});
const MEETING_UPLOAD_URL = CFG.meetingUpload;
const uploadUrl = () => (typeof S!=='undefined' && S && S.kind==='meeting') ? MEETING_UPLOAD_URL : UPLOAD_URL;
const CHUNK_MAX = 3.3 * 1024 * 1024;      // Make-Webhook-Limit 5 MB inkl. Overhead
const MIX_ROT_SEC = 300;                  // Live-Mix: alle 5 Min. eine eigenständige Datei
const AUDIO_CHUNK_SEC = 60;               // Audio spätestens jede Minute hochladen
const VIDEO_BPS = 2_000_000;              // 720p, ca. 0,9 GB pro Stunde
const AUDIO_BPS = 192_000;
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';   // genauer: erkennt Haare, Kleidung, Hände
const SEG_FALLBACK = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const ICE_URL = 'https://hook.eu2.make.com/y63dpmbosbinmsrw1fv6iahydgx10xv7';   // Make-Webhook, der kurzlebige Cloudflare-TURN-Zugänge liefert. Leer = nur STUN.
let ICE = [{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}];
async function loadIce(){ if(!ICE_URL) return; try{ const r=await fetch(ICE_URL,{cache:'no-store'}); const j=await r.json(); const valid=Array.isArray(j.iceServers)?j.iceServers.filter(s=>s&&s.urls):[]; if(valid.length){ ICE=valid; log('TURN-Zugang geladen – auch in strengen Netzen erreichbar.'); } }catch(e){ log('TURN-Zugang nicht erreichbar, nutze STUN: '+e.message); } }

/* ================= Helfer ================= */
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const room = params.get('r');
function ownRoom(r){ try{ const a=JSON.parse(localStorage.getItem('ps-own-rooms')||'[]'); if(!a.includes(r)){ a.push(r); localStorage.setItem('ps-own-rooms',JSON.stringify(a.slice(-30))); } }catch(e){} }
let OWN=[]; try{ OWN=JSON.parse(localStorage.getItem('ps-own-rooms')||'[]'); }catch(e){}
const isHost = !room || OWN.includes(room);   // eigener Link bleibt Gastgeber-Link
let ROOM;
if(room){ ROOM = room; }
else { try{ ROOM = localStorage.getItem('ps-active-room')||''; }catch(e){} if(!ROOM){ ROOM = Math.random().toString(36).slice(2,8); try{ localStorage.setItem('ps-active-room',ROOM); }catch(e){} } ownRoom(ROOM); }
let myId = `bkps-${ROOM}-${Math.random().toString(36).slice(2,7)}`;
let ANCHOR = `bkps-${ROOM}-anchor`;   // fester Treffpunkt pro Raum – wer ihn hält, ist der aktuelle Anker
const MAXROOM = 4;
const slug = s => (s||'gast').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,20)||'gast';
const pad = (n,l=4)=>String(n).padStart(l,'0');
const fmtT = ms => { const s=Math.floor(ms/1000); return `${pad(Math.floor(s/3600),2)}:${pad(Math.floor(s/60)%60,2)}:${pad(s%60,2)}`; };
const fmtMB = b => (b/1048576).toFixed(1)+' MB';
const MOBILE=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform||''));
function notice(t){ const n=$('notice'); n.textContent=t; n.classList.toggle('hidden',!t); }
function log(m){ const el=$('log'); el.textContent = `${new Date().toLocaleTimeString()}  ${m}\n` + el.textContent; console.log(m); }
$('roleLabel').textContent = isHost ? 'Host · Session '+ROOM : 'Gast · Session '+ROOM;
$('grTitle').textContent = isHost ? 'Technik-Check (Host)' : 'Willkommen! Kurzer Technik-Check';
if(!isHost) $('hostPanel').classList.add('hidden');
if(isHost && !CFG.forceMeeting) $('modeRow').classList.remove('hidden');
/* ---- Einladungslink schon vor dem Betreten ---- */
function inviteUrl(){ const meet = isHost ? ($('modeSel')?.value==='meeting') : (S.kind==='meeting'); return location.origin+location.pathname+'?r='+ROOM+(meet?'&m=meeting':''); }
function refreshInvite(){ if(!isHost) return; const p=$('preLink'); if(p) p.value=inviteUrl(); const c=$('preCode'); if(c) c.textContent=ROOM; }
function mailInvite(){ const meet=inviteUrl().includes('m=meeting');
  const subj=meet?'Einladung zum Team-Meeting':'Einladung zur Podcast-Aufnahme';
  const body=(meet?'Hallo,\n\nich lade dich zu einem Online-Meeting ein. Klick zum vereinbarten Zeitpunkt einfach auf diesen Link (am besten Chrome oder Edge am Computer):'
                  :'Hallo,\n\nich lade dich zu einer Podcast-Aufnahme ein. Klick zum vereinbarten Zeitpunkt einfach auf diesen Link (am besten Chrome oder Edge am Computer):')
    +'\n\n'+inviteUrl()+'\n\nDu musst nichts installieren.\n\nViele Grüße';
  location.href='mailto:?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body); }
if(isHost){ $('invitePre').classList.remove('hidden'); refreshInvite();
  $('modeSel').addEventListener('change',refreshInvite);
  $('preCopy').onclick=()=>{ navigator.clipboard.writeText($('preLink').value).then(()=>{ $('preCopy').textContent='Kopiert ✓'; setTimeout(()=>$('preCopy').textContent='Kopieren',1500); }); };
  $('preMail').onclick=mailInvite;
  $('preNew').onclick=()=>{ if(!confirm('Neuen Raum anlegen? Der bisherige Einladungslink funktioniert dann nicht mehr.')) return; ROOM=Math.random().toString(36).slice(2,8); try{ localStorage.setItem('ps-active-room',ROOM); }catch(e){} resetSess(); myId='bkps-'+ROOM+'-'+Math.random().toString(36).slice(2,7); ANCHOR='bkps-'+ROOM+'-anchor'; ownRoom(ROOM); $('roleLabel').textContent='Host · '+($('modeSel')?.value==='meeting'?'Meeting ':'Session ')+ROOM; refreshInvite(); };
}
try{ const n=localStorage.getItem('ps-name'); if(n) $('nameIn').value=n; }catch(e){}

/* ================= IndexedDB (Absturzsicherung) ================= */
const DB = (()=>{ let dbp;
  function open(){ return dbp ||= new Promise((res,rej)=>{ const r=indexedDB.open('podcast-studio',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('chunks',{keyPath:'name'}); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
  async function tx(mode, fn){ const db=await open(); return new Promise((res,rej)=>{ const t=db.transaction('chunks',mode); const s=t.objectStore('chunks'); const out=fn(s); t.oncomplete=()=>res(out&&out.result!==undefined?out.result:out); t.onerror=()=>rej(t.error); }); }
  return {
    put:o=>tx('readwrite',s=>s.put(o)),
    all:()=>tx('readonly',s=>s.getAll()),
    mark:async name=>{ const db=await open(); return new Promise(res=>{ const t=db.transaction('chunks','readwrite'); const s=t.objectStore('chunks'); const g=s.get(name); g.onsuccess=()=>{ if(g.result){ g.result.uploaded=true; s.put(g.result);} }; t.oncomplete=res; }); },
    clear:()=>tx('readwrite',s=>s.clear())
  };
})();

/* ================= Upload-Warteschlange ================= */
const Up = { queue:[], busy:false, done:0, bytes:0,
  add(item){ this.queue.push(item); this.run(); },
  async run(){
    if(this.busy) return; this.busy=true;
    while(this.queue.length){
      const it=this.queue[0]; let ok=false, wait=2000;
      while(!ok){
        try{
          const fd=new FormData(); fd.append('name',it.name); if(it.fid) fd.append('fid',it.fid); fd.append('file',it.blob,it.name);
          const r=await fetch(uploadUrl(),{method:'POST',body:fd});
          if(!r.ok) throw new Error('HTTP '+r.status);
          ok=true;
        }catch(e){ log(`Upload ${it.name} fehlgeschlagen (${e.message}) – neuer Versuch in ${wait/1000}s`); await new Promise(r=>setTimeout(r,wait)); wait=Math.min(wait*2,30000); }
      }
      await DB.mark(it.name); this.done++; this.bytes+=it.blob.size; this.queue.shift();
    }
    this.busy=false;
  }
};
// Nach Absturz/Neuladen: offene Teile weiter hochladen
DB.all().then(list=>{ const open=list.filter(x=>!x.uploaded).sort((a,b)=>a.name.localeCompare(b.name));
  if(open.length){ log(`${open.length} noch nicht hochgeladene Teile gefunden – lade weiter hoch.`); open.forEach(x=>Up.add(x)); } }).catch(()=>{});

/* ================= Aufnahme pro Spur ================= */
function pickMime(list){ return list.find(m=>window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || ''; }
class Track {
  constructor(kind, stream, opts, ext, upload=true){
    this.upload=upload; this.kind=kind; this.ext=ext; this.idx=0; this.parts=[]; this.size=0; this.firstAt=null; this.lastFlush=Date.now();
    this.stream=stream; this.opts=opts; this.rotating=(kind==='mix'); this.pending=[]; this.stopping=false;
    this.rec=this.mk();
  }
  // Mix: pro Teil ein eigener Recorder → jede Datei ist für sich abspielbar (eigener WebM-Kopf)
  mk(){ const r=new MediaRecorder(this.stream, this.opts); const buf={parts:[],size:0}; if(this.rotating){ this.parts=buf.parts; this.size=0; }
    r.ondataavailable=e=>{ if(!e.data||!e.data.size) return; if(this.firstAt===null) this.firstAt=Date.now();
      if(this.rotating){ buf.parts.push(e.data); buf.size+=e.data.size; this.size=buf.size;
        if(!this.stopping && r===this.rec && (buf.size>=CHUNK_MAX*0.85 || Date.now()-this.lastFlush > MIX_ROT_SEC*1000)) this.rotate();
        return; }
      this.parts.push(e.data); this.size+=e.data.size;
      const tooOld = this.kind==='audio' && Date.now()-this.lastFlush > AUDIO_CHUNK_SEC*1000;
      if(this.size>=CHUNK_MAX*0.85 || tooOld) this.flush(); };
    r.buf=buf; r.done=new Promise(res=>{ r._res=res; r.onstop=()=>this.finish(r); });
    return r; }
  finish(r){ if(r._fin) return; r._fin=true; if(this.rotating) this.emit(r.buf.parts,r.mimeType); else this.flush(); r._res(); }
  // Safari beendet manchmal nie (z. B. nach Mikro-Neustart) – dann nach 5 s selbst abschließen
  waitDone(r){ return Promise.race([r.done, new Promise(res=>setTimeout(()=>{ this.finish(r); res(); },5000))]); }
  rotate(){ const old=this.rec; this.lastFlush=Date.now(); this.rec=this.mk(); try{ this.rec.start(1000); }catch(e){} this.pending.push(this.waitDone(old)); try{ old.stop(); }catch(e){ this.finish(old); } }
  start(){ this.startAt=Date.now(); this.lastFlush=Date.now(); this.rec.start(1000); }
  stop(){ this.stopping=true; const r=this.rec; try{ if(r.state!=='inactive') r.stop(); else this.finish(r); }catch(e){ this.finish(r); } return Promise.all([...this.pending, this.waitDone(r)]); }
  flush(){ if(!this.parts.length) return; const parts=this.parts; this.parts=[]; this.size=0; this.lastFlush=Date.now(); this.emit(parts,this.rec.mimeType); }
  emit(parts,type){ if(!parts.length) return; const blob=new Blob(parts,{type});
    const name=`${S.session}__${S.who}__${this.kind}__${pad(++this.idx)}.${this.ext}`;
    const item={name,blob,uploaded:!this.upload,session:S.session,fid:S.fid||''}; DB.put(item).catch(()=>{}); if(this.upload) Up.add(item); }
}

/* ================= Zustand ================= */
const S = { raw:null, stream:null, kind:'podcast', consents:{}, peer:null, conns:{}, calls:{}, names:{}, status:{}, recording:false, t0:0, session:'', who:'', tracks:[], markers:[], wake:null };
if(params.get('m')==='meeting' || CFG.forceMeeting) S.kind='meeting';
S.plog=[]; S.fid='';
function plog(t){ const d=new Date(); S.plog.push(d.toLocaleDateString('de-DE')+' '+d.toLocaleTimeString('de-DE')+'  '+t); }
function saveSess(){ try{ localStorage.setItem('ps-sess-'+ROOM, JSON.stringify({session:S.session,t0:S.t0,fid:S.fid,idx:S.idx,seg:S.seg,sumSeg:S.sumSeg||0,folge:S.folge||null,used:S.usedSessions,plog:S.plog.slice(-300),ts:Date.now()})); }catch(e){} }
function loadSess(){ try{ const o=JSON.parse(localStorage.getItem('ps-sess-'+ROOM)||'null'); if(o && o.session && Date.now()-o.ts<6*3600e3){ Object.assign(S,{session:o.session,t0:o.t0,fid:o.fid||'',idx:o.idx||{},seg:o.seg||0,sumSeg:o.sumSeg||0,folge:o.folge||null,usedSessions:o.used||[],plog:o.plog||[]}); return o; } }catch(e){} return null; }
loadSess();
function showSess(){ showSumBtn(); showFolge(); const el=$('sessInfo'); if(!el) return; if(!S.session){ el.textContent=''; return; }
  const nm=S.session.replace(/^(\d{4})-(\d\d)-(\d\d)_(\d\d)(\d\d)_/,'$3.$2. $4:$5 · ').replace(/_/g,' ');
  el.innerHTML=(S.recording?'🔴 Aufnahme: ':'Aktuelle Folge: ')+'<b>'+nm+'</b>'+(S.seg>1?' · '+S.seg+' Abschnitte':'')+(isHost&&S.fid?' · <a href="https://drive.google.com/drive/folders/'+S.fid+'" target="_blank" rel="noopener" style="color:var(--acc)">Ordner in Drive</a>':'')
    +(isHost&&!S.recording&&S.seg>0?'<br>„● Aufnahme fortsetzen“ hängt an diese Folge an – „＋ Neue Aufnahme“ beginnt eine neue.':''); }
if(S.kind==='meeting'){ const _ms=document.getElementById('modeSel'); if(_ms) _ms.value='meeting'; applyKind(); }

/* ================= Meeting-Zusammenfassung (Gemini → Google Doc + Mail) ================= */
function sumOn(){ return isHost && !!CFG.summaryUrl; }
function showSumBtn(){ const b=$('sumBtn'); if(!b) return; const show=sumOn() && !!S.session && !!S.fid && !S.recording && (S.seg||0)>0;
  b.classList.toggle('hidden',!show); if(show && !S.sumBusy){ b.disabled=false; b.textContent=(S.sumSeg===S.seg)?'📝 Zusammenfassung neu erstellen':'📝 Zusammenfassung erstellen'; } }
async function requestSummary(auto){
  if(!sumOn() || !S.fid || S.sumBusy) return false; if(auto && S.sumSeg===S.seg) return false;
  S.sumBusy=true; const b=$('sumBtn'); if(b){ b.disabled=true; b.textContent='📝 wartet auf den Upload …'; }
  while(Up.queue.length || Up.busy) await new Promise(r=>setTimeout(r,1000));
  let ok=false; for(let i=0;i<3 && !ok;i++){ try{ const fd=new FormData(); fd.append('fid',S.fid); fd.append('names',Object.values(S.names).join(', '));
      const r=await fetch(CFG.summaryUrl,{method:'POST',body:fd}); ok=r.ok; }catch(e){} if(!ok) await new Promise(r=>setTimeout(r,3000)); }
  S.sumBusy=false;
  if(ok){ S.sumSeg=S.seg; plog('Zusammenfassung angefordert'); saveSess(); if(b){ b.disabled=true; b.textContent='✓ Zusammenfassung kommt in 2–5 Min. per Mail'; setTimeout(showSumBtn,60000); } log('Zusammenfassung angefordert – sie kommt als Google Doc in den Ordner und per Mail.'); }
  else if(b){ b.disabled=false; b.textContent='📝 Zusammenfassung erneut anfordern'; }
  return ok; }
{ const _sb=document.getElementById('sumBtn'); if(_sb) _sb.onclick=()=>requestSummary(false); }
if(isHost) ['recsLink','recsLink2'].forEach(i=>document.getElementById(i)?.classList.remove('hidden'));   // nur Gastgeber sieht „Meine Aufnahmen“

/* ================= Fertige Folge (GitHub-Rechenschritt: Entrauschen, Pegel, MP3 + Einzelspuren, optional Video) ================= */
function folgeOn(){ return isHost && !!CFG.folgeUrl && S.kind!=='meeting'; }
function showFolge(){ const c=$('folgeCard'); if(!c) return; const show=folgeOn() && !!S.session && !!S.fid && !S.recording && (S.seg||0)>0;
  c.classList.toggle('hidden',!show); if(show && S.folge && S.folge.fid===S.fid) { renderFolgeState(); if(S.folge.dl && !S.folgePoll && !S.folge.done) pollFolge(); } }
function folgeOpts(){ return { video:document.querySelector('input[name=fkind]:checked')?.value==='1', dl:$('fDl')?.checked!==false, mail:$('fMail')?.checked!==false }; }
document.querySelectorAll('input[name=fkind]').forEach(r=>r.addEventListener('change',()=>{ $('fkindHint').textContent = folgeOpts().video
  ? 'MP3 + Einzelspuren – plus ein Video mit allen Kameras nebeneinander (dauert länger, je nach Länge 10–30 Min.).'
  : 'MP3 für Spotify & Co. – plus jede Stimme als eigene, gesäuberte Spur zum Weiterschneiden.'; }));
async function requestFolge(o){
  if(!folgeOn() || !S.fid) return false; const b=$('folgeBtn'); if(b){ b.disabled=true; b.textContent='⏳ wird beauftragt …'; }
  while(Up.queue.length || Up.busy){ $('folgeStatus').textContent='Warte, bis alle Teile hochgeladen sind …'; await new Promise(r=>setTimeout(r,1000)); }
  let ok=false; for(let i=0;i<3 && !ok;i++){ try{ const fd=new FormData(); fd.append('fid',S.fid); fd.append('video',o.video?'1':'0'); fd.append('mail',o.mail?'1':'0');
      const r=await fetch(CFG.folgeUrl,{method:'POST',body:fd}); const j=await r.json().catch(()=>({})); ok=r.ok && (j.status==204||j.ok); }catch(e){} if(!ok) await new Promise(r=>setTimeout(r,3000)); }
  if(b){ b.disabled=false; b.textContent='Folge erstellen'; }
  if(!ok){ $('folgeStatus').textContent='Der Auftrag ging nicht raus – bitte gleich nochmal tippen.'; return false; }
  S.folge={fid:S.fid,seg:S.seg,at:Date.now(),video:o.video,dl:o.dl,mail:o.mail,done:false,files:[]}; plog('Folge beauftragt ('+(o.video?'Ton + Video':'nur Ton')+(o.mail?', per Mail':'')+')'); saveSess();
  renderFolgeState(); if(o.dl) pollFolge(); return true; }
function renderFolgeState(){ const f=S.folge; if(!f) return; const st=$('folgeStatus'), box=$('folgeFiles'); const fb=$('folgeBtn'); if(fb && !fb.disabled) fb.textContent=f.done?'Weitere Version erstellen':'Nochmal mit dieser Auswahl';
  if(!f.done){ st.innerHTML='⏳ <b>Deine Folge wird gebaut</b> – meist 2–5 Minuten'+(f.video?', mit Video länger':'')+'. '+(f.mail?'Sie kommt auch per Mail. ':'')+(f.dl?'Die Download-Knöpfe erscheinen hier.':'Du kannst das Fenster schließen.'); box.innerHTML=''; return; }
  st.innerHTML='✅ <b>Fertig!</b> Die Dateien liegen auch im Aufnahme-Ordner in Drive.';
  const lab=n=>/__FOLGE_video/.test(n)?'🎬 Video':/__FOLGE\.mp3$/.test(n)?'🎧 Folge (MP3)':/__SPUR_(.+)\.flac$/.test(n)?'✂️ Spur '+n.match(/__SPUR_(.+)\.flac$/)[1]:n;
  box.innerHTML=f.files.map(x=>`<a class="dl" target="_blank" rel="noopener" href="https://drive.google.com/uc?export=download&id=${x.id}">⬇ ${lab(x.name)}</a>`).join('')
    +(f.files.find(x=>/__FOLGE\.mp3$/.test(x.name))?`<a class="dl" target="_blank" rel="noopener" href="https://drive.google.com/file/d/${f.files.find(x=>/__FOLGE\.mp3$/.test(x.name)).id}/view">▶ Anhören</a>`:''); }
async function pollFolge(){ if(S.folgePoll) return; S.folgePoll=true; const f=S.folge; const until=f.at+(f.video?120:45)*60e3;
  while(S.folge===f && !f.done && Date.now()<until){
    await new Promise(r=>setTimeout(r,20000));
    try{ const fd=new FormData(); fd.append('fid',f.fid); fd.append('action','status'); const t=await (await fetch(CFG.folgeUrl,{method:'POST',body:fd})).text();
      const [ok,ids,names,times]=t.split('\n'); if(ok!=='OK' || !ids) continue;
      const I=ids.split(','), N=names.split(','), T=(times||'').split(',');
      const fresh=I.map((id,k)=>({id,name:N[k],t:Date.parse(T[k])||0})).filter(x=>x.t>f.at-60e3);
      const hasMp3=fresh.some(x=>/__FOLGE\.mp3$/.test(x.name)), hasVid=fresh.some(x=>/__FOLGE_video\.mp4$/.test(x.name));
      if(hasMp3 && (!f.video || hasVid)){ await new Promise(r=>setTimeout(r,15000)); f.files=fresh; f.done=true; saveSess(); }
    }catch(e){} }
  S.folgePoll=false; if(S.folge===f){ if(!f.done) $('folgeStatus').textContent='Das dauert ungewöhnlich lange. Schau später in „📼 Meine Aufnahmen“ oder in dein Postfach.'; else renderFolgeState(); } }
{ const _fb=document.getElementById('folgeBtn'); if(_fb) _fb.onclick=()=>requestFolge(folgeOpts()); }

/* ================= Hintergrund (Freistellung im Browser) ================= */
const BG = { mode:'none', seg:null, loading:null, track:null, busy:false, bkCache:null,
  vid:document.createElement('video'), out:document.createElement('canvas'), person:document.createElement('canvas'), mask:document.createElement('canvas') };
BG.vid.muted=true; BG.vid.playsInline=true;
BG.small=document.createElement('canvas'); BG.small.width=192; BG.small.height=108; BG.last=0; BG.n=0;
const BG_COLORS = { grau:'#3b4048', hell:'#e9ebe6', gruen:'#12271f' };
async function loadSeg(){
  return BG.loading ||= (async()=>{
    const v=await import(VISION+'/vision_bundle.mjs');
    const fs=await v.FilesetResolver.forVisionTasks(VISION+'/wasm');
    const opts=(m,d)=>({baseOptions:{modelAssetPath:m,delegate:d},runningMode:'VIDEO',outputCategoryMask:false,outputConfidenceMasks:true});
    log('Hintergrund-Erkennung wird geladen …');
    let seg;
    try{ seg=await v.ImageSegmenter.createFromOptions(fs,opts(SEG_MODEL,'GPU')); BG.inv=true; }      // Maske 0 = Hintergrund
    catch(e){ try{ seg=await v.ImageSegmenter.createFromOptions(fs,opts(SEG_FALLBACK,'GPU')); }
              catch(e2){ seg=await v.ImageSegmenter.createFromOptions(fs,opts(SEG_FALLBACK,'CPU')); } BG.inv=false; }
    BG.sm=null; BG.seg=seg;
    log('Hintergrund-Erkennung bereit.');
  })().catch(e=>{ BG.loading=null; log('Hintergrund-Erkennung nicht verfügbar: '+e.message); });
}
function videoTrackFor(raw){
  BG.vid.srcObject=new MediaStream([raw]); BG.vid.play().catch(()=>{});
  const s=raw.getSettings(); BG.out.width=s.width||1280; BG.out.height=s.height||720; BG.bkCache=null;
  if(!BG.track){
    BG.track=BG.out.captureStream(30).getVideoTracks()[0];
    // Takt aus einem Worker: läuft auch weiter, wenn das Fenster kurz im Hintergrund ist
    const w=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'],{type:'text/javascript'})));
    w.onmessage=drawFrame;
  }
  return BG.track;
}
/* Zusammensetzen per WebGL: Maske wird weich hochskaliert und erst in voller Auflösung geschärft -> saubere Kanten */
function initGL(){
  const gl=BG.out.getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false}); if(!gl) return null;
  const sh=(t,s)=>{ const o=gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); return o; };
  const pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p; varying vec2 uv; void main(){ uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }'));
  gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision mediump float; varying vec2 uv;
    uniform sampler2D uVid,uMask,uBg; uniform float uOn; uniform vec2 uT;
    float M(vec2 o){ return texture2D(uMask,uv+o*uT).r; }
    void main(){ vec4 v=texture2D(uVid,uv); if(uOn<.5){ gl_FragColor=v; return; }
      float m=M(vec2(0.))*.25+(M(vec2(1.,0.))+M(vec2(-1.,0.))+M(vec2(0.,1.))+M(vec2(0.,-1.)))*.125
             +(M(vec2(1.,1.))+M(vec2(-1.,1.))+M(vec2(1.,-1.))+M(vec2(-1.,-1.)))*.0625;
      float a=smoothstep(.48,.72,m);
      gl_FragColor=vec4(mix(texture2D(uBg,uv).rgb,v.rgb,a),1.); }`));
  gl.linkProgram(pr); if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(pr,'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const tex=i=>{ const t=gl.createTexture(); gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v); return t; };
  tex(0); tex(1); tex(2); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.uniform1i(gl.getUniformLocation(pr,'uVid'),0); gl.uniform1i(gl.getUniformLocation(pr,'uMask'),1); gl.uniform1i(gl.getUniformLocation(pr,'uBg'),2);
  return {gl,uOn:gl.getUniformLocation(pr,'uOn'),uT:gl.getUniformLocation(pr,'uT')};
}
function drawFrame(){
  const v=BG.vid; if(v.readyState<2) return;
  const now=performance.now(); if(now-BG.last<28) return; BG.last=now;   // Rückstau vermeiden
  const W=BG.out.width, H=BG.out.height;
  const G=(BG.gl ||= initGL()); if(!G) return; const gl=G.gl;
  gl.viewport(0,0,W,H);
  gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,v);
  const on=BG.mode!=='none' && BG.seg;
  if(on){
    // Maske: jedes Bild; nur wenn das Gerät dafür zu langsam ist, jedes zweite
    if(!BG.slow || (BG.n++ % 2===0)){ const t0=performance.now();
      try{ BG.seg.segmentForVideo(v, t0, r=>{
        const m=r.confidenceMasks[0], f=m.getAsFloat32Array(), n=f.length;
        if(!BG.sm||BG.sm.length!==n){ BG.sm=new Float32Array(n); BG.m8=new Uint8Array(n); BG.mw=m.width; BG.mh=m.height; for(let i=0;i<n;i++) BG.sm[i]=BG.inv?1-f[i]:f[i]; }
        const sm=BG.sm, m8=BG.m8, inv=BG.inv;
        for(let i=0;i<n;i++){ const p=inv?1-f[i]:f[i]; const s=sm[i]=sm[i]*.3+p*.7; m8[i]=s*255; }   // leichte zeitliche Glättung gegen Flackern
        BG.maskNew=true; }); }catch(e){}
      const dt=performance.now()-t0; BG.avg=(BG.avg||dt)*.9+dt*.1; BG.slow=BG.avg>24; }
    if(BG.maskNew){ gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,BG.mw,BG.mh,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,BG.m8); BG.maskNew=false; }
    // Hintergrund
    let src=null;
    if(BG.mode==='blur'){ const sm=BG.small.getContext('2d'); sm.filter='blur(3px)'; sm.drawImage(v,-4,-3,200,114); src=BG.small; }
    else if(BG.bgKey!==BG.mode+W+'x'+H){ BG.bgKey=BG.mode+W+'x'+H;
      if(BG.mode==='bk') src=bkBackground(W,H); else if(BG.mode==='nicole') src=nicoleBackground(W,H);
      else { const c=BG.flat ||= document.createElement('canvas'); c.width=16; c.height=9; const x=c.getContext('2d'); x.fillStyle=BG_COLORS[BG.mode]||'#3b4048'; x.fillRect(0,0,16,9); src=c; } }
    if(src){ gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,src); if(BG.mode==='blur') BG.bgKey=null; }
  }
  gl.uniform1f(G.uOn, on&&BG.mw?1:0); gl.uniform2f(G.uT, 1/(BG.mw||256), 1/(BG.mh||256));
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
function bkBackground(W,H){
  if(BG.bkCache && BG.bkCache.width===W && BG.bkCache.height===H) return BG.bkCache;
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'#0f1a2e'); g.addColorStop(.55,'#161b3d'); g.addColorStop(1,'#0c0f22'); x.fillStyle=g; x.fillRect(0,0,W,H);
  const glow=(cx,cy,r,col)=>{ const rg=x.createRadialGradient(cx,cy,0,cx,cy,r); rg.addColorStop(0,col); rg.addColorStop(1,'rgba(0,0,0,0)'); x.fillStyle=rg; x.fillRect(0,0,W,H); };
  glow(W*.18,H*.38,W*.42,'rgba(18,150,150,.42)'); glow(W*.82,H*.28,W*.38,'rgba(105,85,215,.32)');
  // Netzwerk-Logo oben rechts
  const s=H*.0024, ox=W-160*s-H*.07, oy=H*.08;
  const N={tl:[40,0],tr:[120,0],ml:[0,70],c:[80,70],mr:[160,70],bl:[40,138],br:[120,138]};
  const P=k=>[ox+N[k][0]*s, oy+N[k][1]*s];
  x.strokeStyle='rgba(150,170,230,.55)'; x.lineWidth=Math.max(1,H*.0022);
  [['tl','tr'],['tl','c'],['tr','c'],['ml','c'],['ml','bl'],['bl','c'],['c','mr'],['mr','br'],['br','c']].forEach(([a,b])=>{ x.beginPath(); x.moveTo(...P(a)); x.lineTo(...P(b)); x.stroke(); });
  const dot=(k,col,r)=>{ x.fillStyle=col; x.beginPath(); x.arc(...P(k),r,0,7); x.fill(); };
  ['tl','ml','bl'].forEach(k=>dot(k,'#8b6cf6',H*.008)); ['tr','mr','br'].forEach(k=>dot(k,'#22d3c5',H*.008)); dot('c','#22d3c5',H*.012);
  // Schriftzug oben links
  const fs=H*.068, lx=H*.07, ly=H*.07;
  x.font=`800 ${fs}px Inter, system-ui, sans-serif`; x.fillStyle='#eef1f8'; x.fillText('BIOHACKING',lx,ly+fs);
  const tg=x.createLinearGradient(lx,0,lx+fs*5.2,0); tg.addColorStop(0,'#14d6c4'); tg.addColorStop(.5,'#4aa3f0'); tg.addColorStop(1,'#8b6cf6');
  x.fillStyle=tg; x.fillText('KOMPAKT',lx,ly+fs*2.05);
  x.font=`600 ${H*.022}px Inter, system-ui, sans-serif`; x.fillStyle='rgba(200,210,235,.75)';
  x.fillText('P E P T I D E  ·  L O N G E V I T Y  ·  B I O H A C K I N G',lx,ly+fs*2.05+H*.05);
  x.fillStyle='rgba(20,214,196,.85)'; x.fillText('D E R   P O D C A S T',lx,ly+fs*2.05+H*.09);
  BG.bkCache=c; return c;
}
function nicoleBackground(W,H){
  if(BG.nkCache && BG.nkCache.width===W && BG.nkCache.height===H) return BG.nkCache;
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d');
  // warmer, ruhiger Verlauf: Creme -> Salbei
  const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,'#F7F4EF'); g.addColorStop(.55,'#ECF1E8'); g.addColorStop(1,'#D8E5D4'); x.fillStyle=g; x.fillRect(0,0,W,H);
  const glow=(cx,cy,r,col)=>{ const rg=x.createRadialGradient(cx,cy,0,cx,cy,r); rg.addColorStop(0,col); rg.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=rg; x.fillRect(0,0,W,H); };
  glow(W*.2,H*.78,W*.5,'rgba(107,140,116,.20)'); glow(W*.85,H*.2,W*.42,'rgba(184,149,106,.14)');
  // Zweig-Logo oben rechts (aus Nicoles Bildmarke)
  const s=H*.0030, ox=W-H*.16, oy=H*.07;
  x.save(); x.translate(ox,oy); x.scale(s,s);
  x.strokeStyle='#4a7a63'; x.lineWidth=1.6; x.lineCap='round';
  x.beginPath(); x.moveTo(40,62); x.lineTo(40,20); x.stroke();
  const leaf=(cx,cy,rx,ry,rot,op)=>{ x.save(); x.translate(cx,cy); x.rotate(rot*Math.PI/180); x.globalAlpha=op; x.fillStyle='#4a7a63'; x.beginPath(); x.ellipse(0,0,rx,ry,0,0,7); x.fill(); x.restore(); };
  leaf(30,50,9,4.5,-38,.72); leaf(50,46,9,4.5,38,.72); leaf(29,35,8,4,-30,.58); leaf(51,32,8,4,30,.58);
  x.globalAlpha=1; x.fillStyle='#B8956A'; x.beginPath(); x.arc(40,20,4,0,7); x.fill();
  x.restore();
  // Schriftzug unten links – Serif-Wortmarke + Claim
  const lx=H*.08, ly=H*.84;
  x.textBaseline='alphabetic';
  x.fillStyle='#2D4A3E'; x.font=`600 ${H*.066}px 'Cormorant Garamond', Georgia, serif`;
  x.fillText('Nicole Ohlemüller', lx, ly);
  x.fillStyle='#6B7E74'; x.font=`400 ${H*.030}px 'Jost', system-ui, sans-serif`;
  x.fillText('Führen mit Präsenz', lx, ly+H*.052);
  BG.nkCache=c; return c;
}
function setBg(mode){
  BG.mode=mode; document.querySelectorAll('.bgSel').forEach(s=>s.value=mode);
  try{ localStorage.setItem('ps-bg',mode); }catch(e){}
  if(mode!=='none') loadSeg();
}
document.querySelectorAll('.bgSel').forEach(s=>s.addEventListener('change',()=>setBg(s.value)));
if(MOBILE) notice('Tipp: Am Computer (Chrome oder Edge) läuft die Aufnahme am stabilsten. Am Handy kannst du ebenfalls teilnehmen – der Hintergrund-Filter ist dort aber nicht verfügbar.');
if(MOBILE){ document.querySelectorAll('.bgSel').forEach(s=>{ s.disabled=true; s.options[0].textContent='Am Handy nicht verfügbar'; }); }
else try{ const b=localStorage.getItem('ps-bg'); if(b) setBg(b); }catch(e){}

/* ================= Geräte & Vorschau ================= */
let ac, selfAnalyser;
/* Live-Mix: alle Stimmen in einer Spur (für sofortiges Anhören und die lokale Sicherung) */
const MIX={dest:null,src:{}};
function mixDest(){ ac ||= new AudioContext(); if(!MIX.dest) MIX.dest=ac.createMediaStreamDestination(); return MIX.dest; }
function mixAdd(id,stream){ try{ if(!stream||!stream.getAudioTracks().length) return; mixDel(id); const src=ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())); src.connect(mixDest()); MIX.src[id]=src; }catch(e){} }
function mixDel(id){ try{ MIX.src[id]&&MIX.src[id].disconnect(); }catch(e){} delete MIX.src[id]; }
async function listDevices(){
  const d=await navigator.mediaDevices.enumerateDevices();
  const fill=(sel,kind)=>{ const cur=sel.value; sel.innerHTML=''; d.filter(x=>x.kind===kind).forEach((x,i)=>{ const o=document.createElement('option'); o.value=x.deviceId; o.textContent=x.label||`${kind} ${i+1}`; sel.appendChild(o); }); if(cur) sel.value=cur; };
  fill($('micSel'),'audioinput'); fill($('camSel'),'videoinput');
  const none=document.createElement('option'); none.value='none'; none.textContent='Keine Kamera (nur Audio)'; $('camSel').appendChild(none);
}
async function getStream(){
  if(S.raw) S.raw.getTracks().forEach(t=>{ t.onended=null; t.onmute=null; t.stop(); });
  const hp=$('headphones').checked;
  const cam=$('camSel').value;
  const constraints={
    audio:{ deviceId:$('micSel').value?{exact:$('micSel').value}:undefined, echoCancellation:(S.kind==='meeting')?true:!hp, noiseSuppression:true, autoGainControl:true, channelCount:1, sampleRate:48000 },
    video: cam==='none' ? false : { deviceId:cam?{exact:cam}:undefined, width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:30} }
  };
  try{ S.raw=await navigator.mediaDevices.getUserMedia(constraints); }
  catch(e){ constraints.video=false; S.raw=await navigator.mediaDevices.getUserMedia(constraints); log('Kamera nicht verfügbar – nur Audio.'); }
  const vt=S.raw.getVideoTracks()[0];
  S.stream = (vt && !MOBILE) ? new MediaStream([...S.raw.getAudioTracks(), videoTrackFor(vt)]) : S.raw;   // am Handy Kamera direkt (stabiler)
  $('previewVid').srcObject=S.stream;
  const selfV=document.querySelector(`[data-peer="${myId}"] video`); if(selfV){ selfV.srcObject=S.stream; selfV.play?.().catch(()=>{}); }
  watchMic();
  ac ||= new AudioContext();
  selfAnalyser=meterFor(S.stream,$('selfMeter'));
  mixAdd('self',S.stream);
  // Laufende Calls mit neuen Spuren versorgen
  Object.values(S.calls).forEach(c=>{ const pc=c.peerConnection; if(!pc) return; pc.getSenders().forEach(snd=>{ const t=S.stream.getTracks().find(x=>x.kind===snd.track?.kind); if(t) snd.replaceTrack(t); }); });
}
function meterFor(stream, el){
  if(!stream.getAudioTracks().length) return;
  const src=ac.createMediaStreamSource(stream); const an=ac.createAnalyser(); an.fftSize=1024; src.connect(an);
  const buf=new Float32Array(an.fftSize);
  (function loop(){ an.getFloatTimeDomainData(buf); let p=0; for(const v of buf) p=Math.max(p,Math.abs(v)); el.style.width=Math.min(100,Math.sqrt(p)*110)+'%'; requestAnimationFrame(loop); })();
  return an;
}
(async()=>{
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){ notice('Dieser Browser kann nicht aufnehmen. Wenn du den Link aus WhatsApp, Mail oder einer anderen App geöffnet hast: bitte den Link kopieren und direkt in Safari (iPhone) bzw. Chrome (Android/Computer) öffnen.'); $('joinBtn').disabled=true; return; }
  try{ S.stream=await navigator.mediaDevices.getUserMedia({audio:true,video:true}).catch(()=>navigator.mediaDevices.getUserMedia({audio:true})); S.stream.getTracks().forEach(t=>t.stop()); S.stream=null;
    await listDevices(); await getStream(); }
  catch(e){ notice('Kein Zugriff auf Mikrofon/Kamera ('+e.name+'). Bitte im Browser die Freigabe für diese Seite erlauben und die Seite neu laden. Falls der Link in einer App (WhatsApp, Mail) geöffnet wurde: direkt in Safari bzw. Chrome öffnen.'); }
})();
['micSel','camSel','headphones'].forEach(id=>$(id).addEventListener('change',()=>getStream()));

/* ================= Verbindung (PeerJS / WebRTC) – raum-basiert, owner-unabhängig ================= */
let amAnchor=false, rv=null, rvTimer=null;
$('joinBtn').onclick=async()=>{
  const name=$('nameIn').value.trim(); if(!name){ $('nameIn').focus(); return; }
  try{ localStorage.setItem('ps-name',name); }catch(e){}
  if(CFG.forceMeeting) S.kind='meeting'; else if(isHost) S.kind=$('modeSel').value;
  S.who=slug(name)+(isHost?'':'-'+myId.slice(-3)); S.names[myId]=name;
  applyKind();
  ac?.resume?.();
  $('greenroom').classList.add('hidden'); $('studio').classList.remove('hidden');
  addTile(myId,name,S.stream,true);
  plog(name+' betritt '+CFG.art+' '+CFG.room+' (Raum '+ROOM+')');
  if(isHost && S.session){ $('recBtn').textContent=(S.kind==='meeting')?'● Aufzeichnung fortsetzen':'● Aufnahme fortsetzen'; $('newRecBtn').classList.remove('hidden'); } showSess();
  $('guestLink').value=guestUrl();
  await loadIce();
  startPeer();
  setInterval(sendStatus,2000); renderStatus();
};
function startPeer(){
  S.peer=new Peer(myId,{config:{iceServers:ICE}});
  S.peer.on('open',()=>{ log('Mit Signalserver verbunden.'); findRoom(); });
  S.peer.on('error',e=>{ log('Verbindungsfehler: '+e.type); if(e.type==='peer-unavailable' && String(e.message||'').includes(ANCHOR)){ const c=rv; rv=null; try{ c&&c.close(); }catch(_){} scheduleReelect(); } });
  S.peer.on('connection',c=>setupConn(c));
  S.peer.on('call',call=>{ if(call.metadata?.type==='screen'){ call.answer(); call.on('stream',st=>addTile('screen-'+call.peer,'🖥️ '+(call.metadata.name||S.names[call.peer]||'Bildschirm'),st,false)); call.on('close',()=>removeTile('screen-'+call.peer)); return; } call.answer(S.stream); setupCall(call); });
}
/* --- Raum halten / finden: wer zuerst da ist, hält den Raum (Anker). Geht er, übernimmt automatisch der nächste.
       Die Medienverbindungen der anderen bleiben dabei bestehen – der Anker dient nur dem Finden neuer Teilnehmer. --- */
function serveRoster(rc){ rc.on('open',()=>{
    const peers=[myId,...Object.keys(S.conns)];
    if(peers.length>=MAXROOM){ try{rc.send({t:'full'});}catch(e){} setTimeout(()=>{try{rc.close()}catch(e){}},800); return; }
    try{ rc.send({t:'roster',peers,names:S.names,recording:S.recording,session:S.session,t0:S.t0,fid:S.fid,kind:S.kind}); }catch(e){}
    setTimeout(()=>{try{rc.close()}catch(e){}},2000); }); }
function becomeAnchor(ap){ amAnchor=true; S.anchorPeer=ap; log('Du hältst den Raum gerade offen.');
  ap.on('connection',serveRoster);
  ap.on('disconnected',()=>{ try{ap.reconnect();}catch(e){} });
  ap.on('error',e=>{ log('Raum-Hinweis: '+e.type); }); }
function claimAnchor(onBusy){ let done=false; const ap=new Peer(ANCHOR,{config:{iceServers:ICE}});
  ap.on('open',()=>{ done=true; becomeAnchor(ap); });
  ap.on('error',e=>{ if(done) return; if(e.type==='unavailable-id'){ try{ap.destroy();}catch(_){} onBusy&&onBusy(); } else { log('Raum-Fehler: '+e.type); setTimeout(()=>onBusy&&onBusy(),1500); } }); }
function findRoom(){ if(S.left) return; claimAnchor(connectRendezvous); }
function connectRendezvous(){ if(S.left||amAnchor) return;
  let c; try{ c=S.peer.connect(ANCHOR,{reliable:true,metadata:{name:S.names[myId]}}); }catch(e){ return scheduleReelect(); }
  rv=c;
  setTimeout(()=>{ if(rv===c && !c.open && !S.left && !amAnchor){ rv=null; try{ c.close(); }catch(e){} scheduleReelect(); } },7000);
  c.on('open',()=>{ try{ c.send({t:'join',name:S.names[myId]}); }catch(e){} });
  c.on('data',d=>{
    if(d.t==='full'){ notice('Der Raum ist voll (max. '+MAXROOM+' Personen).'); try{c.close()}catch(e){} return; }
    if(d.t==='roster'){ Object.assign(S.names,d.names); if(d.kind){ S.kind=d.kind; applyKind(); }
      (d.peers||[]).forEach(p=>{ if(p!==myId) connectTo(p); });
      if(d.recording) startRec(d.session,d.t0,false,d.fid); } });
  c.on('error',()=>scheduleReelect());
  c.on('close',()=>{ if(!S.left && !amAnchor) scheduleReelect(); }); }
function scheduleReelect(){ if(S.left||amAnchor||rvTimer) return;
  rvTimer=setTimeout(()=>{ rvTimer=null; if(S.left||amAnchor) return; claimAnchor(connectRendezvous); }, 400+Math.random()*1600); }
function connectTo(id){ if(!id||id===myId||id===ANCHOR||S.conns[id]||S.left) return;
  const c=S.peer.connect(id,{reliable:true,metadata:{name:S.names[myId]}}); setupConn(c,false);
  const call=S.peer.call(id,S.stream,{metadata:{name:S.names[myId]}}); setupCall(call,false); }
function setupConn(c,incoming=true){ if(c.peer===ANCHOR) return;
  S.conns[c.peer]=c; if(incoming && c.metadata?.name) S.names[c.peer]=c.metadata.name;
  c.on('open',()=>{ log(`Datenkanal zu ${S.names[c.peer]||c.peer} offen.`); plog((S.names[c.peer]||'Teilnehmer')+' ist verbunden');
    try{ c.send({t:'hello',name:S.names[myId]}); }catch(e){} if(screenStream) callScreen(c.peer); });
  c.on('data',d=>onData(c.peer,d));
  c.on('close',()=>{ log(`${S.names[c.peer]||c.peer} hat die Verbindung getrennt.`); delete S.conns[c.peer]; removeTile(c.peer); renderStatus(); });
}
function setupCall(call,incoming=true){
  S.calls[call.peer]=call; if(incoming && call.metadata?.name) S.names[call.peer]=call.metadata.name;
  call.on('stream',st=>{ notice(''); addTile(call.peer,S.names[call.peer]||'Gast',st,false); });
  const pc=call.peerConnection;
  if(pc) pc.addEventListener('iceconnectionstatechange',()=>{ log('Verbindung zu '+(S.names[call.peer]||'Teilnehmer')+': '+pc.iceConnectionState);
    if(pc.iceConnectionState==='failed') notice('Die direkte Verbindung zu '+(S.names[call.peer]||'einem Teilnehmer')+' kommt nicht zustande – das Netz (meist Mobilfunk oder Firmen-WLAN) blockiert sie. Bitte in ein normales WLAN wechseln und die Seite neu laden.');
    if(pc.iceConnectionState==='connected'||pc.iceConnectionState==='completed') notice(''); });
  call.on('close',()=>removeTile(call.peer));
}
function broadcast(msg){ Object.values(S.conns).forEach(c=>{ if(c.open) c.send(msg); }); }
function onData(from,d){
  switch(d.t){
    case 'hello': S.names[from]=d.name; const tl=document.querySelector(`[data-peer="${from}"] .name`); if(tl) tl.textContent=d.name; break;
    case 'roster': Object.assign(S.names,d.names); if(d.kind){ S.kind=d.kind; applyKind(); } d.peers.forEach(p=>connectTo(p)); if(d.recording) startRec(d.session,d.t0,false,d.fid); break;
    case 'bye': S.calls[from]?.close(); delete S.calls[from]; removeTile(from); log(`${S.names[from]||'Teilnehmer'} hat ${CFG.art} ${CFG.room} verlassen.`); plog(`${S.names[from]||'Teilnehmer'} hat ${CFG.art} ${CFG.room} verlassen`); break;
    case 'full': alert((CFG.art==='den'?'Der ':'Das ')+CFG.room+' ist voll.'); break;
    case 'rec-start': startRec(d.session,d.t0,true,d.fid); break;
    case 'rec-stop': stopRec(); break;
    case 'consent-req': showConsent(d.session,d.t0,d.fid); break;
    case 'consent': S.consents[from]={name:S.names[from]||d.name,ok:d.ok}; renderConsents(); break;
    case 'screen-on': log((S.names[from]||'Teilnehmer')+' teilt den Bildschirm.'); break;
    case 'screen-off': removeTile('screen-'+from); break;
    case 'marker': addMarker(d.m,false); break;
    case 'status': S.status[from]=d; renderStatus(); break;
  }
}

/* ================= Kacheln ================= */
function addTile(id,name,stream,self){
  removeTile(id);
  const div=document.createElement('div'); div.className='tile'; div.dataset.peer=id;
  const v=document.createElement('video'); v.autoplay=true; v.playsInline=true; v.muted=self; v.srcObject=stream;
  const n=document.createElement('div'); n.className='name'; n.textContent=name+(self?' (du)':'');
  const m=document.createElement('div'); m.className='meter lvl'; const mi=document.createElement('div'); m.appendChild(mi);
  div.append(v,n,m); $('tiles').appendChild(div);
  if(ac) try{ meterFor(stream,mi); }catch(e){}
  if(!stream.getVideoTracks().length) v.style.background='#1c2030';
  if(self) v.play().catch(()=>{}); else v.play().catch(()=>$('soundBtn').classList.remove('hidden'));
  if(!self && ac && !String(id).startsWith('screen-')) mixAdd(id,stream);
}
function removeTile(id){ mixDel(id); document.querySelector(`[data-peer="${id}"]`)?.remove(); }

/* ================= Aufnahme steuern ================= */
$('recBtn').onclick=async()=>{
  if(S.stoppingRec) return;
  if(!S.recording){
    if(Object.keys(S.conns).length===0 && !confirm('Noch kein Gast verbunden. Trotzdem starten?')) return;
    const cont=!!S.session; const d=new Date();
    const who=[S.names[myId],...Object.keys(S.conns).map(id=>S.names[id])].filter(Boolean).map(n=>{ const x=slug(n); return x.charAt(0).toUpperCase()+x.slice(1); }).join('-').slice(0,60);
    let session=cont?S.session:`${d.getFullYear()}-${pad(d.getMonth()+1,2)}-${pad(d.getDate(),2)}_${pad(d.getHours(),2)}${pad(d.getMinutes(),2)}_${S.kind==='meeting'?'Meeting':'Podcast'}_${who||ROOM}`;
    if(!cont){ const base=session; let k=2; while((S.usedSessions||[]).includes(session)) session=base+'-'+(k++); }
    $('recBtn').disabled=true; const fid=(cont&&S.fid)?S.fid:await ensureFolder(session); $('recBtn').disabled=false;
    if(S.kind==='meeting'){
      const t0=cont?S.t0:Date.now(); S.consents={};
      broadcast({t:'consent-req',session,t0,fid});
      $('consentList').classList.remove('hidden'); renderConsents();
      showConsent(session,t0,fid);        // Host stimmt für sich selbst zu
      return;
    }
    await countdown(); const t0=cont?S.t0:Date.now();
    broadcast({t:'rec-start',session,t0,fid}); startRec(session,t0,false,fid);
  } else {
    if(!confirm('Aufnahme beenden?')) return;
    broadcast({t:'rec-stop'}); stopRec();
  }
};
async function ensureFolder(name){ $('recBadge').textContent='Ordner wird angelegt …';
  for(let i=0;i<3;i++){ try{ const fd=new FormData(); fd.append('init','1'); fd.append('folder',name); const r=await fetch(uploadUrl(),{method:'POST',body:fd}); const j=await r.json(); if(j&&j.folder) return j.folder; }catch(e){} await new Promise(r=>setTimeout(r,1500)); }
  log('Session-Ordner konnte nicht angelegt werden – Dateien landen im Hauptordner.'); return ''; }
async function countdown(){ const el=$('countdown'); el.style.display='flex'; for(const n of [3,2,1]){ el.textContent=n; await new Promise(r=>setTimeout(r,800)); } el.style.display='none'; }
function startRec(session,t0,withCountdown,fid){
  if(S.recording) return;
  const cont=S.session===session;
  S.fid = fid || (cont ? S.fid : '');
  S.usedSessions ||= []; if(!S.usedSessions.includes(session)) S.usedSessions.push(session);
  S.recording=true; S.session=session; S.t0=t0; if(!cont){ S.markers=[]; S.idx={}; S.seg=0; } S.trackHist=[]; S.seg=(S.seg||0)+1; S.idx ||= {};
  $('newRecBtn').classList.add('hidden');
  const aMime=pickMime(['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4']);
  const aExt=aMime.includes('mp4')?'m4a':aMime.includes('ogg')?'ogg':'webm';
  const audioOnly=new MediaStream(S.stream.getAudioTracks());
  S.tracks=[new Track('audio',audioOnly,{mimeType:aMime,audioBitsPerSecond:AUDIO_BPS},aExt), new Track('mix',mixDest().stream,{mimeType:aMime,audioBitsPerSecond:64000},aExt,isHost)];
  if(S.stream.getVideoTracks().length){
    const vMime=pickMime(['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4']);
    S.tracks.push(new Track('video',S.stream,{mimeType:vMime,videoBitsPerSecond:VIDEO_BPS,audioBitsPerSecond:128000},vMime.includes('mp4')?'mp4':'webm'));
  }
  S.tracks.forEach(t=>{ t.idx=S.idx[t.kind]||0; t.start(); });
  $('recBtn').textContent='■ Aufnahme beenden'; $('markBtn').disabled=false;
  $('recBadge').textContent='AUFNAHME'; $('recBadge').classList.add('live');
  navigator.wakeLock?.request('screen').then(w=>S.wake=w).catch(()=>{});
  S.timer=setInterval(()=>$('timer').textContent=fmtT(Date.now()-S.t0),500);
  log('Aufnahme läuft – Session '+session); plog((cont?'Aufnahme fortgesetzt: ':'Aufnahme gestartet: ')+session); saveSess(); showSess();
}
async function stopRec(){
  if(!S.recording) return; S.recording=false; S.stoppingRec=true;
  $('recBtn').disabled=true; $('recBtn').textContent='⏳ Aufnahme wird beendet …';
  try{ await Promise.all(S.tracks.map(t=>t.stop())); }catch(e){}
  S.stoppingRec=false; $('recBtn').disabled=false;
  S.idx ||= {}; S.tracks.forEach(t=>{ S.idx[t.kind]=t.idx; });
  clearInterval(S.timer); S.wake?.release?.();
  $('recBtn').textContent=(S.kind==='meeting')?'● Aufzeichnung fortsetzen':'● Aufnahme fortsetzen'; $('markBtn').disabled=true; if(isHost) $('newRecBtn').classList.remove('hidden');
  $('recBadge').textContent='beendet – lädt hoch'; $('recBadge').classList.remove('live');
  const meta={ session:S.session, segment:S.seg, who:S.who, name:S.names[myId], host:isHost, t0:S.t0, ua:navigator.userAgent, headphones:$('headphones').checked,
    tracks:[...(S.trackHist||[]),...S.tracks].map(t=>({kind:t.kind,mime:t.rec.mimeType,startAt:t.startAt,firstDataAt:t.firstAt,offsetMs:t.startAt-S.t0,parts:t.idx})),
    markers:isHost?S.markers:undefined, participants:isHost?S.names:undefined };
  const blob=new Blob([JSON.stringify(meta,null,2)],{type:'application/json'});
  S.trackHist=[];
  const item={name:`${S.session}__${S.who}__meta${S.seg>1?'_'+S.seg:''}.json`,blob,uploaded:false,session:S.session,fid:S.fid||''}; DB.put(item).catch(()=>{}); Up.add(item);
  plog('Aufnahme beendet (Abschnitt '+S.seg+')'); saveSess(); showSess();
  if(isHost){ const txt=['Protokoll – '+S.session.replace(/_/g,' '),'Raum: '+ROOM+' · Art: '+(S.kind==='meeting'?'Meeting':'Podcast'),'Teilnehmer: '+Object.values(S.names).join(', '),'',...S.plog,'',
      'Marker:',...(S.markers.length?S.markers.map(m=>'  '+fmtT(m.ms)+' – '+m.by+(m.label?': '+m.label:'')):['  (keine)'])].join('\n');
    const pi={name:`${S.session}__protokoll__${pad(S.seg)}.txt`,blob:new Blob([txt],{type:'text/plain'}),uploaded:false,session:S.session,fid:S.fid||''}; DB.put(pi).catch(()=>{}); Up.add(pi); }
  log('Aufnahme beendet. Restliche Teile werden hochgeladen …');
}

$('copyBtn').onclick=()=>{ navigator.clipboard.writeText($('guestLink').value).then(()=>{ $('copyBtn').textContent='Kopiert ✓'; setTimeout(()=>$('copyBtn').textContent='Kopieren',1500); }); };
$('mailBtn').onclick=mailInvite;

/* ================= Meeting-Modus & Einwilligung ================= */
function applyKind(){
  const meet=S.kind==='meeting';
  if(CFG.brand==='nicole'){ document.title='Nicole Ohlemüller · Online-Raum'; $('roleLabel').textContent=(isHost?CFG.hostWord:'Gast')+' · Raum '+ROOM; }
  else { document.title = meet?'Team-Meeting':'Podcast-Studio';
    $('roleLabel').textContent = (isHost?'Host':'Gast')+' · '+(meet?'Meeting':'Session')+' '+ROOM;
    const h=document.querySelector('header h1'); if(h) h.textContent = meet?'👥 Team-Meeting':'🎙️ Podcast-Studio'; }
  const ht=document.querySelector('#hostPanel h2'); if(ht) ht.textContent = meet?'Teilnehmer einladen':'Gast einladen';
  $('inviteHint').textContent = meet
    ? 'Diesen Link an deine Teilnehmer schicken (max. 2 weitere). Jeder stimmt der Aufzeichnung selbst zu.'
    : 'Diesen Link an deinen Gast schicken (max. 2 Gäste). Er braucht nichts zu installieren.';
  $('recBtn').textContent = S.recording ? '■ Aufnahme beenden' : (S.session ? (meet?'● Aufzeichnung fortsetzen':'● Aufnahme fortsetzen') : (meet?'● Aufzeichnung starten':'● Aufnahme starten'));
}
// Gast-Einladungslink trägt die Session-Art
function guestUrl(){ return location.origin+location.pathname+'?r='+ROOM+(S.kind==='meeting'?'&m=meeting':''); }
let consentPending=null;
function showConsent(session,t0,fid){
  consentPending={session,t0,fid};
  $('consentText').textContent = isHost
    ? 'Du zeichnest dieses Meeting auf. Deine eigene Spur startet mit deiner Zustimmung. Jeder Teilnehmer stimmt für sich selbst zu.'
    : 'Der Host möchte dieses Meeting aufzeichnen (Bild und Ton). Deine Aufnahme startet nur, wenn du zustimmst. Stimmst du nicht zu, bleibst du im Gespräch, wirst aber nicht aufgezeichnet.';
  $('consent').classList.remove('hidden');
}
$('consentYes').onclick=()=>{
  $('consent').classList.add('hidden');
  const c=consentPending; consentPending=null; if(!c) return;
  broadcast({t:'consent',name:S.names[myId],ok:true});
  S.consents[myId]={name:S.names[myId],ok:true}; renderConsents();
  startRec(c.session,c.t0,false,c.fid);
};
$('consentNo').onclick=()=>{
  $('consent').classList.add('hidden'); consentPending=null;
  broadcast({t:'consent',name:S.names[myId],ok:false});
  S.consents[myId]={name:S.names[myId],ok:false}; renderConsents();
  notice('Du nimmst teil, wirst aber nicht aufgezeichnet.');
};
function renderConsents(){
  if(S.kind!=='meeting'){ $('consentList').classList.add('hidden'); return; }
  const ids=[myId,...Object.keys(S.conns)];
  const rows=ids.map(id=>{ const c=S.consents[id]; const n=S.names[id]||'…';
    const s=!c?'<span class="wait">wartet…</span>':c.ok?'<span class="ok">stimmt zu ✓</span>':'<span class="bad">keine Aufzeichnung</span>';
    return n+': '+s; });
  const el=$('consentList'); el.classList.remove('hidden'); el.innerHTML='Aufzeichnungs-Einwilligung<br>'+rows.join('<br>');
}

/* ================= Bildschirm teilen ================= */
let screenStream=null, screenCalls={};
$('shareBtn').onclick=async()=>{
  if(screenStream){ stopShare(); return; }
  try{ screenStream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15},audio:false}); }
  catch(e){ return; }
  screenStream.getVideoTracks()[0].addEventListener('ended',stopShare);
  addTile('screen-'+myId,'🖥️ '+(S.names[myId]||'Bildschirm'),screenStream,true);
  $('shareBtn').textContent='🖥️ Teilen beenden';
  Object.keys(S.conns).forEach(callScreen);
  broadcast({t:'screen-on',name:S.names[myId]});
};
function callScreen(id){ if(!screenStream||!S.peer) return; try{ screenCalls[id]=S.peer.call(id,screenStream,{metadata:{type:'screen',name:S.names[myId]}}); }catch(e){} }
function stopShare(){ if(!screenStream) return;
  screenStream.getTracks().forEach(t=>t.stop()); screenStream=null;
  Object.values(screenCalls).forEach(c=>{try{c.close()}catch(e){}}); screenCalls={};
  removeTile('screen-'+myId); const b=$('shareBtn'); if(b) b.textContent='🖥️ Bildschirm teilen';
  broadcast({t:'screen-off',id:myId});
}

/* ================= Studio verlassen ================= */
$('leaveBtn').onclick=async()=>{
  if(S.recording){
    if(!confirm(isHost?'Die Aufnahme läuft noch. Aufnahme für alle beenden und '+CFG.room+' verlassen?':'Die Aufnahme läuft noch. Deine Aufnahme wird beendet und fertig hochgeladen. '+CFG.room+' wirklich verlassen?')) return;
    if(isHost) broadcast({t:'rec-stop'});
    await stopRec();
  }
  stopShare(); S.left=true; clearTimeout(rvTimer); if(rv){ try{rv.close();}catch(e){} } if(S.anchorPeer){ try{S.anchorPeer.destroy();}catch(e){} S.anchorPeer=null; } amAnchor=false; broadcast({t:'bye'});
  Object.values(S.calls).forEach(c=>{ try{ c.close(); }catch(e){} }); S.calls={};
  S.raw?.getTracks().forEach(t=>t.stop());                       // Kamera und Mikro aus
  $('studio').classList.add('hidden'); $('leftScreen').classList.remove('hidden');
  $('rejoinBtn').textContent='Wieder betreten';
  const fl=$('folderLink'); if(fl && isHost && S.fid){ fl.href='https://drive.google.com/drive/folders/'+S.fid; fl.classList.remove('hidden'); }
  const done=()=>Up.queue.length===0 && !Up.busy;
  while(!done()){ $('leftMsg').textContent=`Deine Aufnahme wird noch hochgeladen (${Up.queue.length} Teile offen) – bitte dieses Fenster offen lassen.`; await new Promise(r=>setTimeout(r,1000)); }
  sendStatus();                                                   // Host sieht: Warteschlange 0
  let sumTxt=''; if(sumOn() && S.fid && (S.seg||0)>0){ const sent = S.sumSeg===S.seg || await requestSummary(true); sumTxt = sent ? ' Die Zusammenfassung mit Aufgaben kommt in 2–5 Minuten per Mail und liegt dann als Google Doc im Ordner.' : ' Die Zusammenfassung konnte nicht angefordert werden – beim Wieder-Betreten auf „📝 Zusammenfassung erstellen“ tippen.'; }
  let folTxt=''; const fc=$('folgeCard');
  if(fc && folgeOn() && S.fid && (S.seg||0)>0){ $('leftMsg').after(fc); fc.classList.remove('hidden');
    if(!(S.folge && S.folge.fid===S.fid && S.folge.seg===S.seg)) await requestFolge({video:false,dl:true,mail:true}); else renderFolgeState();
    folTxt=' Deine fertige Folge wird gebaut (unten kannst du zusätzlich ein Video bestellen).'; }
  $('leftMsg').textContent='✓ Alles hochgeladen.'+sumTxt+folTxt+(folTxt?'':' Du kannst dieses Fenster jetzt schließen.'); $('leftMsg').className='ok';
  setTimeout(()=>{ try{ S.peer?.destroy(); }catch(e){} },1500);
};
$('rejoinBtn').onclick=()=>location.reload();
$('backupBtn2').onclick=()=>$('backupBtn').click();

/* ================= Marker ================= */
function addMarker(m,send){
  S.markers.push(m); plog('Marker '+fmtT(m.ms)+(m.label?': '+m.label:'')+' ('+m.by+')'); const li=document.createElement('li'); li.textContent=`${fmtT(m.ms)} – ${m.by}${m.label?': '+m.label:''}`; $('markers').prepend(li);
  if(send) broadcast({t:'marker',m});
}
function setMarker(){ if(!S.recording) return; addMarker({ms:Date.now()-S.t0,label:$('markLabel').value.trim(),by:S.names[myId]},true); $('markLabel').value=''; }
$('markBtn').onclick=setMarker;
document.addEventListener('keydown',e=>{ if(e.key.toLowerCase()==='m' && document.activeElement.tagName!=='INPUT') setMarker(); });

/* ================= Status ================= */
function sendStatus(){ const st={t:'status',name:S.names[myId],done:Up.done,bytes:Up.bytes,queued:Up.queue.length+S.tracks.reduce((a,t)=>a+(t.parts.length?1:0),0),rec:S.recording};
  S.status[myId]=st; broadcast(st); renderStatus();
  if(!S.recording && S.session && st.queued===0) $('recBadge').textContent='alles hochgeladen ✓'; }
function renderStatus(){
  const ids=[myId,...Object.keys(S.conns)];
  $('statusBody').innerHTML=ids.map(id=>{ const s=S.status[id]||{}; const conn=id===myId?'<span class="ok">du</span>':(S.conns[id]?.open?'<span class="ok">verbunden</span>':'<span class="bad">getrennt</span>');
    const q=s.queued??'–'; return `<tr><td>${S.names[id]||id}</td><td>${conn}</td><td>${s.bytes!=null?fmtMB(s.bytes)+' · '+s.done+' Teile':'–'}</td><td class="${q===0?'ok':'wait'}">${q}</td></tr>`; }).join('');
}
window.addEventListener('beforeunload',e=>{ if(S.recording||Up.queue.length){ e.preventDefault(); e.returnValue='Aufnahme läuft oder Upload nicht fertig.'; } });

/* ================= Lokale Sicherung ================= */
$('backupBtn').onclick=async()=>{
  const list=(await DB.all()).filter(x=>x.session===S.session||!S.session);
  if(!list.length){ alert('Keine lokalen Daten vorhanden.'); return; }
  const groups={}; list.sort((a,b)=>a.name.localeCompare(b.name)).forEach(x=>{ const k=x.name.includes('__mix__')?x.name:x.name.replace(/__\d{4}\.(\w+)$/,'.$1'); (groups[k] ||= []).push(x.blob); });
  for(const [name,blobs] of Object.entries(groups)){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(blobs,{type:blobs[0].type})); a.download=name; a.click(); await new Promise(r=>setTimeout(r,600)); }
};

/* ================= Sicherungen fürs iPhone: Mikro neu verbinden, Ton freischalten, Aufnahme fortsetzen ================= */
let reviving=false, quietSince=0, quietWarned=false;
function micDead(){ const a=S.raw&&S.raw.getAudioTracks()[0]; return !a||a.readyState==='ended'||a.muted; }
function watchMic(){ const a=S.raw&&S.raw.getAudioTracks()[0]; if(!a) return;
  a.onended=()=>reviveMic('Mikrofon wurde beendet');
  a.onmute=()=>setTimeout(()=>{ if(a.muted && document.visibilityState==='visible') reviveMic('Mikrofon war stumm'); },1500); }
function makeTracks(){
  const aMime=pickMime(['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4']);
  const aExt=aMime.includes('mp4')?'m4a':aMime.includes('ogg')?'ogg':'webm';
  const out=[new Track('audio',new MediaStream(S.stream.getAudioTracks()),{mimeType:aMime,audioBitsPerSecond:AUDIO_BPS},aExt), new Track('mix',mixDest().stream,{mimeType:aMime,audioBitsPerSecond:64000},aExt,isHost)];
  if(S.stream.getVideoTracks().length){ const vMime=pickMime(['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4']);
    out.push(new Track('video',S.stream,{mimeType:vMime,videoBitsPerSecond:VIDEO_BPS,audioBitsPerSecond:128000},vMime.includes('mp4')?'mp4':'webm')); }
  return out; }
async function restartRecorders(){ const old=S.tracks; await Promise.all(old.map(t=>t.stop()));
  S.idx ||= {}; old.forEach(t=>{ S.idx[t.kind]=t.idx; }); S.trackHist=(S.trackHist||[]).concat(old);
  S.tracks=makeTracks(); S.tracks.forEach(t=>{ t.idx=S.idx[t.kind]||0; t.start(); }); saveSess(); log('Aufnahme läuft mit neu verbundenem Mikrofon weiter.'); }
async function reviveMic(why){ if(reviving||S.left) return; reviving=true; log('Mikrofon wird neu verbunden ('+why+') …');
  plog('Mikrofon neu verbunden ('+why+')');
  try{ await getStream(); if(S.recording) await restartRecorders(); ac?.resume?.(); quietSince=0; quietWarned=false; notice(''); log('Mikrofon wieder verbunden.'); }
  catch(e){ notice('Dein Mikrofon ist gerade nicht erreichbar ('+e.name+'). Bitte die Seite neu laden und den Zugriff erlauben.'); }
  reviving=false; }
function playAll(){ document.querySelectorAll('#tiles video').forEach(v=>{ if(!v.muted) v.play().catch(()=>$('soundBtn').classList.remove('hidden')); }); }
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState!=='visible') return;
  ac?.resume?.(); playAll();
  setTimeout(()=>{ if(S.raw && micDead()) reviveMic('nach App-Wechsel'); },800); });
$('soundBtn').onclick=()=>{ ac?.resume?.(); document.querySelectorAll('#tiles video').forEach(v=>{ if(!v.muted) v.play().catch(()=>{}); }); $('soundBtn').classList.add('hidden'); };
$('micBtn').onclick=()=>reviveMic('von Hand');
function resetSess(){ S.session=''; S.fid=''; S.t0=0; S.seg=0; S.idx={}; S.plog=[]; S.markers=[]; S.sumSeg=0; S.folge=null; const mk=document.getElementById('markers'); if(mk) mk.innerHTML=''; }
$('newRecBtn').onclick=()=>{ if(S.recording) return; resetSess(); $('newRecBtn').classList.add('hidden'); applyKind(); showSess(); $('recBtn').click(); };
// Wächter: kommt vom eigenen Mikro gar nichts an?
setInterval(()=>{ if(!selfAnalyser||S.left||!ac||ac.state!=='running'||$('studio').classList.contains('hidden')) return;
  const b=new Float32Array(selfAnalyser.fftSize); selfAnalyser.getFloatTimeDomainData(b); let p=0; for(const v of b) p=Math.max(p,Math.abs(v));
  if(p>0.002){ quietSince=0; if(quietWarned){ quietWarned=false; notice(''); } return; }
  if(!quietSince){ quietSince=Date.now(); return; }
  // Stille allein ist normal (Zuhören + Rauschunterdrückung) – warnen nur, wenn das Mikro wirklich ausgefallen ist
  if(Date.now()-quietSince>10000 && !quietWarned && micDead()){ quietWarned=true;
    if(!S.recording) reviveMic('kein Ton vom Mikrofon');
    else notice('Dein Mikrofon ist gerade ausgefallen. Bitte tippe auf „🎤 Mikro neu verbinden“.'); } },2000);

// ---- Als App installieren (PC: Chrome/Edge, iPhone: Safari) ----
(function(){
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  if(standalone) return;
  const btn=document.getElementById('installBtn'); if(!btn) return;
  let deferred=null;
  window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); deferred=e; btn.classList.remove('hidden'); });
  window.addEventListener('appinstalled',()=>btn.classList.add('hidden'));
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios){ btn.classList.remove('hidden'); }
  btn.addEventListener('click',async()=>{
    if(deferred){ deferred.prompt(); try{ await deferred.userChoice; }catch(e){} deferred=null; btn.classList.add('hidden'); return; }
    if(ios){ alert('So kommt das Studio auf deinen Home-Bildschirm:\n\n1. Unten auf das Teilen-Symbol tippen (Quadrat mit Pfeil nach oben)\n2. „Zum Home-Bildschirm“ wählen\n3. Oben rechts auf „Hinzufügen“ tippen'); }
  });
})();
