const MOCK=new URLSearchParams(location.search).has("mock");
// SAFE MODE (the CrazyGames version): no chat, no custom pictures, no list of strangers online, no Google login.
// Turned on by window.CRAZYGAMES=true in index.html, on crazygames.com, or with ?safe for testing.
const CG=window.CRAZYGAMES===true || /crazygames/i.test(location.hostname) || new URLSearchParams(location.search).has("safe");
// CG = the CrazyGames version (CrazyGames saving and names, no songs, no rules popup, no 2.0 reset).
// SAFE = safe mode (no chat, top 10 leaderboard, fewer global messages). On for CrazyGames, and for the school version with window.SAFEMODE=true.
const SAFE=CG || window.SAFEMODE===true || new URLSearchParams(location.search).has("safemode");
// Never wait forever for Firebase (for example when the free daily limit is used up)
const within=(p,ms,fallback)=>Promise.race([Promise.resolve(p).catch(()=>fallback),new Promise(r=>setTimeout(()=>r(fallback),ms))]);
let cloudDown=false;
G.setFeatures({newTiers:false,u11:false}); // turned on at release time (or for owners / early access)
// Update 13 (quests, mutations, titles, collection rewards, languages, Christmas): early access on the school version first.
// CrazyGames gets it later: set window.U13=true in its index.html (or remove "!CG ||" here).
const U13=!CG || window.U13===true;
G.setFeatures({u13:U13});
let net;
const {TIERS,ITEMS,MACHINES,ACH,DAILY,COLL_MILESTONES,PITY_SPINS,fmt,oneIn}=G;
const $=id=>document.getElementById(id);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KEY="rngsim-save-v1";
let S=null;

/* ---------- save / load ---------- */
function loadLocal(){ try{ const raw=localStorage.getItem(KEY+":"+net.myUid()); if(raw){ const s=JSON.parse(raw); if(s&&s.v===1&&s.nick) return fix(s);} }catch(e){} return null; }
function fix(s){ if(CG) G.wipeIfOld(s); G.fixLevels(s);   // school version keeps old progress
  const d=G.newState(s.nick); for(const k in d) if(s[k]===undefined) s[k]=d[k];   // fixLevels first: old saves (no xp yet) get Level 15
  for(const k in d.settings) if(s.settings[k]===undefined) s.settings[k]=d.settings[k];
  for(const k in d.stats) if(s.stats[k]===undefined) s.stats[k]=d.stats[k]; return s; }
let saveT=0, dirty=false, lastCloud=0, cloudBusy=false;
function save(){ if(S&&U13){ G.mutTrim(S); u13Soon(); } dirty=true; clearTimeout(saveT); saveT=setTimeout(()=>{ try{ localStorage.setItem(KEY+":"+net.myUid(),JSON.stringify(S)); }catch(e){} },250); }
let cloudBack=0;   // after a failed save, wait before trying again so writes don't pile up and lag the game
async function cloudSave(force){
  if(!S||!dirty||cloudBusy||BLOCKED) return;
  const gap=(net&&net.saveIsCheap&&net.saveIsCheap())?10000:60000;
  if(!force && Date.now()-lastCloud<gap) return;
  if(Date.now()<cloudBack) return;
  cloudBusy=true; dirty=false; lastCloud=Date.now();
  const job=net.writeSave(S).then(()=>true,()=>false);
  const ok=await within(job,8000,false);
  if(!ok){ dirty=true; cloudBack=Date.now()+120000; if(!cloudDown){ cloudDown=true; toast("⚠️ Online saving is paused (the server is busy). Your progress is still saved on this device."); } }
  else cloudDown=false;
  await within(job,30000,false);   // never start a new save while the old one is still stuck
  cloudBusy=false;
}
setInterval(()=>cloudSave(false),2000);
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden"){ cloudSave(true); publishNow(); } });
window.addEventListener("beforeunload",()=>{ try{ if(S) localStorage.setItem(KEY+":"+net.myUid(),JSON.stringify(S)); }catch(e){} cloudSave(true); });

/* ---------- item art ---------- */
const P={
 ski:'<g stroke-linecap="round" stroke-linejoin="round"><path d="M8 46L54 26" stroke="currentColor" stroke-width="7" fill="none"/><path d="M12 56L58 36" stroke="currentColor" stroke-width="7" fill="none"/><path d="M54 26Q60 23 58 18M58 36Q64 33 62 28" stroke="currentColor" stroke-width="5" fill="none"/><path d="M20 8L44 50M36 8L28 54" stroke="#fff" stroke-width="3" opacity=".9"/><circle cx="20" cy="8" r="3" fill="#fff"/><circle cx="36" cy="8" r="3" fill="#fff"/></g>',
 gem:'<path d="M32 6L54 24L32 58L10 24Z"/><path d="M10 24H54M22 24L32 6L42 24L32 58Z" fill="none" stroke="#fff6" stroke-width="2"/>',
 orb:'<circle cx="32" cy="32" r="23"/>',
 star:'<path d="M32 5l7.6 16.5 18 2-13.4 12.3 3.8 17.8L32 44.6 16 53.6l3.8-17.8L6.4 23.5l18-2z"/>',
 crystal:'<path d="M32 4L44 20L40 58H24L20 20Z"/><path d="M32 4V58M20 20H44" stroke="#fff5" stroke-width="2" fill="none"/>',
 coin:'<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="16" fill="none" stroke="#fff7" stroke-width="3"/>',
 crown:'<path d="M9 48L13 18L24 32L32 12L40 32L51 18L55 48Z"/><rect x="9" y="48" width="46" height="7" rx="2"/>',
 shard:'<path d="M20 5L49 22L41 59L13 41Z"/><path d="M20 5L32 34L41 59M32 34L13 41" stroke="#fff5" stroke-width="2" fill="none"/>',
 heart:'<path d="M32 56C10 40 6 28 10 19c4-9 16-10 22 0 6-10 18-9 22 0 4 9 0 21-22 37Z"/>',
 moon:'<path d="M42 8A25 25 0 1 0 56 44 20 20 0 1 1 42 8Z"/>',
 bolt:'<path d="M36 4L12 36H30L26 60L52 26H34Z"/>',
 ring:'<circle cx="32" cy="36" r="18" fill="none" stroke-width="9" stroke="currentColor"/><path d="M24 10h16l6 8-14 10-14-10Z"/>',
 cube:'<path d="M32 6L56 19V45L32 58L8 45V19Z"/><path d="M8 19L32 32L56 19M32 32V58" stroke="#0005" stroke-width="2" fill="none"/>',
 sword:'<path d="M44 6L58 6L58 20L30 48L22 40Z"/><path d="M14 38L26 50L22 54L18 50L12 56L8 52L14 46L10 42Z"/>',
 shield:'<path d="M32 5L54 13V30C54 44 44 54 32 59C20 54 10 44 10 30V13Z"/><path d="M32 12V52M17 28H47" stroke="#fff5" stroke-width="2.5" fill="none"/>',
 potion:'<path d="M26 5H38V20C47 24 53 32 53 41C53 52 44 59 32 59C20 59 11 52 11 41C11 32 17 24 26 20Z"/><rect x="23" y="3" width="18" height="6" rx="2"/><path d="M15 40H49" stroke="#fff6" stroke-width="2.5"/>',
 skull:'<path d="M32 5C17 5 8 15 8 29C8 37 12 43 18 46V56H46V46C52 43 56 37 56 29C56 15 47 5 32 5Z"/><circle cx="22" cy="30" r="6" fill="#120818"/><circle cx="42" cy="30" r="6" fill="#120818"/><path d="M29 42L32 37L35 42Z" fill="#120818"/>',
 key:'<circle cx="20" cy="22" r="14"/><circle cx="20" cy="22" r="6" fill="#120818"/><path d="M30 30L56 56L50 60L46 56L42 60L38 56L42 52L26 36Z"/>',
 flame:'<path d="M32 4C36 16 50 22 50 40C50 52 42 60 32 60C22 60 14 52 14 40C14 30 20 24 24 18C26 26 28 28 31 30C31 20 30 12 32 4Z"/><path d="M32 34C35 40 40 43 40 49C40 54 36 57 32 57C28 57 24 54 24 49C24 44 29 40 32 34Z" fill="#fff8"/>',
 snowflake:'<g stroke="currentColor" stroke-width="6" stroke-linecap="round" fill="none"><path d="M32 4V60M8 18L56 46M8 46L56 18"/><path d="M24 8L32 14L40 8M24 56L32 50L40 56" stroke-width="4"/></g><circle cx="32" cy="32" r="7"/>',
 planet:'<circle cx="32" cy="32" r="18"/><ellipse cx="32" cy="34" rx="29" ry="8" fill="none" stroke="currentColor" stroke-width="4" transform="rotate(-18 32 34)"/>',
 trophy:'<path d="M18 6H46V24C46 33 40 39 32 39C24 39 18 33 18 24Z"/><path d="M18 10H8C8 22 13 26 18 26M46 10H56C56 22 51 26 46 26" fill="none" stroke="currentColor" stroke-width="4"/><rect x="28" y="38" width="8" height="10"/><rect x="18" y="48" width="28" height="9" rx="2"/>',
 mushroom:'<path d="M6 32C6 16 18 6 32 6C46 6 58 16 58 32Z"/><rect x="23" y="31" width="18" height="26" rx="6"/><circle cx="22" cy="20" r="5" fill="#fff8"/><circle cx="40" cy="16" r="4" fill="#fff8"/><circle cx="46" cy="26" r="3" fill="#fff8"/>',
 eye:'<path d="M2 32C12 16 22 10 32 10C42 10 52 16 62 32C52 48 42 54 32 54C22 54 12 48 2 32Z"/><circle cx="32" cy="32" r="12" fill="#120818"/><circle cx="36" cy="28" r="4" fill="#fff"/>',
 feather:'<path d="M50 4C28 8 14 26 14 46L10 58L16 56L20 48C40 46 56 30 50 4Z"/><path d="M48 8L18 50" stroke="#0005" stroke-width="2"/>'
};
function art(it, unknown){
  const sh=P[it.shape]||P.gem;
  if(unknown) return `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#1d1430" stroke="#3b2a58" stroke-width="2" color="#1d1430">${sh}</g><text x="32" y="40" text-anchor="middle" font-family="Chakra Petch" font-size="22" fill="#7d6aa0">?</text></svg>`;
  const h=it.hue, t=it.t, l=t>=6?70:55;
  let extra = t>=7 ? `<circle cx="32" cy="32" r="30" fill="none" stroke="hsl(${(h+120)%360} 100% 70%)" stroke-width="1.5" stroke-dasharray="3 5"/>` : "";
  if(t===10) return `<svg viewBox="0 0 64 64" aria-hidden="true" class="glitch"><g fill="#000" stroke="#ff1f3d" stroke-width="2" color="#000" transform="translate(-2 1)" opacity=".8">${sh}</g><g fill="#ff1f3d" stroke="#120000" stroke-width="2" stroke-linejoin="round" color="#ff1f3d" transform="translate(1 -1)">${sh}</g><path d="M4 22H60M4 40H60" stroke="#000" stroke-width="3" opacity=".7"/></svg>`;
  if(t===11) return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="7" rx="15" ry="4" fill="none" stroke="#ffd54a" stroke-width="2.5"/><g fill="#fff8e0" stroke="#e8b923" stroke-width="2.5" stroke-linejoin="round" color="#fff8e0">${sh}</g><ellipse cx="25" cy="22" rx="7" ry="4" fill="#fff" opacity=".8" transform="rotate(-30 25 22)"/></svg>`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${extra}<g fill="hsl(${h} 80% ${l}%)" stroke="hsl(${h} 70% ${l-28}%)" stroke-width="2" stroke-linejoin="round" color="hsl(${h} 80% ${l}%)">${sh}</g><ellipse cx="25" cy="22" rx="7" ry="4" fill="#fff" opacity=".45" transform="rotate(-30 25 22)"/></svg>`;
}
// custom profile pictures (from Realtime Database), cached
const picCache=new Map();
function picOf(uid){ const c=picCache.get(uid); return c&&c.v; }
async function loadPics(uid,fresh){
  if(SAFE||!uid||!net||!net.rtdbOk()) return {};
  const c=picCache.get(uid); if(c&&!fresh&&Date.now()-c.t<300000) return c.v;
  const v=await within(net.getPics(uid),6000,{}); picCache.set(uid,{v:v||{},t:Date.now()}); return v||{};
}
const safeImg=s=>typeof s==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
function pfpHTML(uid,i,size){ const v=picOf(uid); if(v&&safeImg(v.pfp)) return `<img src="${v.pfp}" width="${size}" height="${size}" alt="" style="border-radius:50%;object-fit:cover;width:${size}px;height:${size}px;flex:none">`; return avatar(i,size); }
// Avatars 0-7 are faces. 8+ are icons (some are unlocked by getting a rarity: need = rarity number)
const AV2=[["star",48],["crown",45,0,11],["flame",12],["gem",310],["planet",255],["heart",345],["bolt",55],["snowflake",195],["mushroom",355],["eye",185],["skull",0],["sword",210],["trophy",42,0,16],["cube",280],["moon",230],["ski",200,0,22],["star",0,1,27]];
const AV_COUNT=8+AV2.length, AV_COLL=AV_COUNT;   // after these: one collection picture per rarity (Update 13)
const avColl=i=>i>=AV_COLL && i<AV_COLL+TIERS.length ? i-AV_COLL : -1;
const avNeed=i=>i<8?0:(AV2[i-8][3]||0);
function avatar(i,size){
  if(avColl(i)>=0){ const t=avColl(i), c=TIERS[t].c, z=size||64;
    return `<svg viewBox="0 0 64 64" width="${z}" height="${z}" aria-hidden="true"><rect width="64" height="64" fill="#120a24"/><circle cx="32" cy="32" r="27" fill="none" stroke="${c}" stroke-width="5"/><g transform="translate(14 13) scale(.56)" fill="${c}" stroke="${c}" color="${c}">${P.trophy||P.star}</g><text x="32" y="58" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" font-family="sans-serif">${TIERS[t].n.slice(0,9)}</text></svg>`; }
  if(i>=8 && AV2[i-8]){
    const [sh,h,rainbow]=AV2[i-8], z=size||64;
    const bg=rainbow?`<defs><linearGradient id="rb${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff00ff"/><stop offset=".35" stop-color="#00e5ff"/><stop offset=".7" stop-color="#ffe600"/><stop offset="1" stop-color="#ff0080"/></linearGradient></defs><rect width="64" height="64" fill="url(#rb${i})"/>`:`<rect width="64" height="64" fill="hsl(${h} 60% 18%)"/><circle cx="32" cy="32" r="28" fill="hsl(${h} 70% 30%)"/>`;
    const col=rainbow?"#fff":`hsl(${h} 90% 66%)`;
    return `<svg viewBox="0 0 64 64" width="${z}" height="${z}" aria-hidden="true">${bg}<g transform="translate(10 10) scale(.69)" fill="${col}" stroke="${col}" color="${col}">${P[sh]}</g></svg>`;
  }
  const h=(i*53+280)%360, f=["M20 40q12 10 24 0","M22 42h20","M20 44q12-8 24 0","M22 40q10 6 20 0"][i%4];
  return `<svg viewBox="0 0 64 64" width="${size||64}" height="${size||64}" aria-hidden="true"><rect width="64" height="64" fill="hsl(${h} 70% 30%)"/><circle cx="32" cy="34" r="20" fill="hsl(${h} 85% 62%)"/><circle cx="25" cy="30" r="3.5" fill="#160b29"/><circle cx="39" cy="30" r="3.5" fill="#160b29"/><path d="${f}" stroke="#160b29" stroke-width="3" fill="none" stroke-linecap="round"/>${i%3===0?`<path d="M14 18l8 6M50 18l-8 6" stroke="hsl(${h} 85% 75%)" stroke-width="4" stroke-linecap="round"/>`:""}</svg>`;
}

/* ---------- sound ---------- */
let AC=null, musicT=null, musicStep=0, musicGain=null, sdkMuted=false;   // sdkMuted = CrazyGames' mute button
function ac(){ if(!AC){ try{ AC=new (window.AudioContext||window.webkitAudioContext)(); musicGain=AC.createGain(); musicGain.connect(AC.destination); }catch(e){} } if(AC&&AC.state==="suspended") AC.resume(); return AC; }
function tone(freq,dur,type,vol,delay){
  if(!S||S.settings.mute||sdkMuted) return; const a=ac(); if(!a) return;
  const v=(vol||.3)*S.settings.sfx; if(v<=0) return;
  const o=a.createOscillator(), g=a.createGain(), t=a.currentTime+(delay||0);
  o.type=type||"sine"; o.frequency.setValueAtTime(freq,t);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+.01); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+dur+.05);
}
function sfx(kind,tier){
  if(kind==="click") tone(660,.06,"square",.08);
  else if(kind==="tick") tone(900+Math.random()*300,.03,"square",.04);
  else if(kind==="sell") {tone(880,.08,"triangle",.15);tone(1320,.1,"triangle",.12,.06);}
  else if(kind==="bad") tone(150,.25,"sawtooth",.12);
  else if(kind==="win"){
    const base=[330,392,440,523,587,659,784,880,988,1047,1175,1319,1397,1480,1568,1661,1760][tier||0]||1760;
    tone(base,.15,"triangle",.2); if(tier>=2) tone(base*1.25,.15,"triangle",.18,.08); if(tier>=3) tone(base*1.5,.3,"triangle",.18,.16);
    if(tier>=5){ tone(base*2,.5,"sawtooth",.12,.26); tone(base*.5,.6,"sine",.25,0); }
  }
  else if(kind==="mystery"){ [55,58,61.7].forEach((f,i)=>tone(f,4.5,"sawtooth",.18,i*.4)); tone(1760,3,"sine",.05,1.5); }
}
/* ---------- music: 4 songs (1-3 are beats made live in the browser, 4 is an MP3) ---------- */
const TRACKS=[
  {n:"Neon Arcade", ms:300},
  {n:"Lucky Lo-Fi", ms:380, needs:true},
  {n:"Hype Spin", ms:150, needs:true},
  {n:"Abtin Is Cool On Rap 🎤", mp3:"abtin-rap.mp3", needs:true},
  {n:"Food ASMR (GONE WRONG) 🍔", mp3:"food-asmr.mp3"}
].filter(t=>!(CG&&t.mp3));   // CrazyGames version: only the built-in songs
const MEL=[262,330,392,523,392,330,294,349,440,587,440,349,247,311,370,494,370,311,262,330,392,659,523,392];
const LOFI=[[220,262,330],[196,247,294],[175,220,262],[196,247,330]];
const HYPE=[55,55,65,55,73,55,65,49];
let noiseBuf=null, rapAudio=null, musicPaused=false;
function trackNow(){ let t=(S&&S.settings.track)||0; if(!TRACKS[t]) t=0; if(TRACKS[t]&&TRACKS[t].needs&&!G.FEATURES.newTiers) t=0; return t; }
function musicOn(){ return S&&!S.settings.mute&&!sdkMuted&&S.settings.music>0&&!musicPaused; }
function noise(t,dur,vol,hp){
  if(!noiseBuf){ noiseBuf=AC.createBuffer(1,AC.sampleRate*.5,AC.sampleRate); const d=noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; }
  const s=AC.createBufferSource(), f=AC.createBiquadFilter(), g=AC.createGain(); s.buffer=noiseBuf; f.type="highpass"; f.frequency.value=hp;
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0001,t+dur); s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t); s.stop(t+dur+.02);
}
function kick(t,vol){ const o=AC.createOscillator(), g=AC.createGain(); o.frequency.setValueAtTime(140,t); o.frequency.exponentialRampToValueAtTime(40,t+.15); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0001,t+.25); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+.3); }
function note(t,f,dur,type,vol){ const o=AC.createOscillator(), g=AC.createGain(); o.type=type; o.frequency.value=f; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.02); g.gain.exponentialRampToValueAtTime(.0001,t+dur); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+dur+.05); }
function musicTick(){
  const tr=trackNow();
  if(TRACKS[tr].mp3){ syncRap(); return; } else stopMp3s();
  if(!musicOn()||!AC) return;
  const v=S.settings.music, t=AC.currentTime, st=musicStep++;
  if(tr===0){ const n=MEL[st%MEL.length]; note(t,n/2,.32,"triangle",.06*v); if(st%4===1) note(t,n/4,1,"sine",.08*v); }
  else if(tr===1){ const bar=Math.floor(st/8)%LOFI.length, s=st%8;
    if(s===0) LOFI[bar].forEach(f=>note(t,f,2.6,"sine",.035*v));
    if(s===0||s===5) kick(t,.18*v); if(s===4) noise(t,.18,.05*v,1500); noise(t,.05,.025*v,7000); }
  else if(tr===2){ const s=st%16;
    if(s%4===0) kick(t,.25*v); if(s%8===4) noise(t,.15,.09*v,1800); if(s%2===1) noise(t,.04,.04*v,8000);
    if(s%2===0) note(t,HYPE[(st>>1)%HYPE.length]*2,.14,"sawtooth",.04*v); if(s===0) note(t,[523,587,659,784][(st>>4)%4],.5,"square",.025*v); }
}
const mp3s={};
function stopMp3s(except){ for(const k in mp3s) if(k!==except && !mp3s[k].paused) mp3s[k].pause(); }
function syncRap(){
  const src=TRACKS[trackNow()].mp3; if(!src) return stopMp3s();
  stopMp3s(src);
  if(!mp3s[src]){ mp3s[src]=new Audio(src+"?v=1"); mp3s[src].loop=true; }
  const au=mp3s[src]; au.volume=Math.min(1,Math.max(0,(S?S.settings.music:0)));
  if(musicOn()){ if(au.paused) au.play().catch(()=>{}); } else if(!au.paused) au.pause();
}

function startMusic(){
  ac(); const ms=TRACKS[trackNow()].ms||300;
  if(musicT && musicT.ms===ms) return;
  if(musicT) clearInterval(musicT.id);
  musicT={id:setInterval(musicTick,ms),ms};
  syncRap();
}
document.addEventListener("pointerdown",()=>{ if(S) startMusic(); },{once:false});

/* ---------- toasts, confetti, shake ---------- */
function toast(html,tier){
  const d=document.createElement("div"); d.className="toast"+(tier!=null?" t"+tier:""); d.innerHTML=html; $("toasts").prepend(d);
  setTimeout(()=>d.remove(),4200); while($("toasts").children.length>4) $("toasts").lastChild.remove();
}
const cv=$("confetti"), cx=cv.getContext("2d"); let parts=[], confRaf=0;
function confetti(n,colors){
  if(S.settings.reduce) return;
  cv.width=innerWidth; cv.height=innerHeight;
  for(let i=0;i<n;i++) parts.push({x:innerWidth/2,y:innerHeight/3,vx:(Math.random()-.5)*14,vy:-Math.random()*12-4,r:Math.random()*6+3,c:colors[i%colors.length],a:Math.random()*6,l:120+Math.random()*60});
  if(!confRaf) confRaf=requestAnimationFrame(confStep);
}
function confStep(){
  cx.clearRect(0,0,cv.width,cv.height);
  parts=parts.filter(p=>p.l-->0);
  for(const p of parts){ p.x+=p.vx; p.y+=p.vy; p.vy+=.3; p.vx*=.99; p.a+=.2; cx.save(); cx.translate(p.x,p.y); cx.rotate(p.a); cx.fillStyle=p.c; cx.fillRect(-p.r/2,-p.r/4,p.r,p.r/2); cx.restore(); }
  confRaf = parts.length ? requestAnimationFrame(confStep) : 0;
  if(!parts.length) cx.clearRect(0,0,cv.width,cv.height);
}
function shake(){ if(!S.settings.shake||S.settings.reduce) return; document.body.classList.remove("shake"); void document.body.offsetWidth; document.body.classList.add("shake"); setTimeout(()=>document.body.classList.remove("shake"),1600); }

/* ---------- navigation ---------- */
const VIEWS=[["spin","Spin"],["xmas","🎄 Christmas"],["machines","Machines"],["inventory","Inventory"],["crafter","Crafter"],["pets","Spin Pets"],["shop","Shop"],["chat","Chat"],["trade","Trade"],["friends","Friends"],["collection","Collection"],["rebirth","Rebirth"],["daily","Daily Rewards"],["leaderboards","Leaderboards"],["achievements","Achievements"],["profile","Profile"],["settings","Settings"],["rules","Rules & Privacy"],["updates","Updates"]];
let view="spin";
/* ---------- Server sleeping: when Firebase's free daily limit is used up ----------
   Trade, Friends and Leaderboards get a lock until the server wakes up (Firebase resets at midnight in California).
   Everything else keeps working, and progress is still saved. */
let sleeping=new URLSearchParams(location.search).has("sleep"), sleepCheckT=null;
const SLEEP_TABS=["trade","friends","leaderboards"];
const isQuota=e=>/resource-exhausted|quota/i.test(String(e&&(e.code||"")+" "+(e&&e.message||"")));
function wakeTime(){ try{ const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"numeric",second:"numeric",hourCycle:"h23"}).formatToParts(new Date());
    const g=t=>+p.find(x=>x.type===t).value, sec=g("hour")*3600+g("minute")*60+g("second");
    return new Date(Date.now()+(86400-sec)*1000).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}); }catch(e){ return "tomorrow"; } }
const sleepMsg=()=>`<b>😴 Server sleeping.</b> Right now our server is taking a nap, because so many people played today! Trading, Friends and Leaderboards wake up again at about <b>${wakeTime()}</b>. You can still spin, craft, open pets and buy sodas, and your progress is still saved. 💜`;
function setSleeping(on){
  if(on===sleeping) return; sleeping=on;
  $("sleepBar").hidden=!on; if(on) $("sleepBar").innerHTML=sleepMsg();
  if(on && SLEEP_TABS.includes(view)) go("spin");
  if(!on) toast("<b>☀️ The server woke up!</b> Trading, Friends and Leaderboards are back.");
  renderNav();
  clearInterval(sleepCheckT); if(on) sleepCheckT=setInterval(()=>publishNow(),5*60000);   // try again every 5 minutes
}
function noteErr(e){ if(isQuota(e)) setSleeping(true); }
function renderNav(){
  const dailyReady=S&&G.dailyState(S,new Date(net.serverNowSync())).canClaim, rbReady=S&&S.money>=G.rebirthCost(S.rebirths);
  const html=VIEWS.filter(([k])=>(k!=="xmas"||U13)&&(k!=="crafter"||G.FEATURES.newTiers)&&((k!=="pets"&&k!=="chat")||G.FEATURES.u11)&&!(SAFE&&k==="chat")).map(([k,n])=>{ const lk=!lvOpen(k); return `<button data-v="${k}" aria-current="${k===view}" class="${lk?"lvLocked":sleeping&&SLEEP_TABS.includes(k)?"zz":""}" ${lk?`title="Level up to ${G.unlockLevel(k)} to unlock this tab!"`:""}>${lk||(sleeping&&SLEEP_TABS.includes(k))?"🔒 ":""}${n}${(k==="daily"&&(dailyReady||questReady()))||(k==="xmas"&&U13&&G.xmasLive(net.serverNowSync())&&!(S&&S.xmasSeen))||(k==="rebirth"&&rbReady)||(k==="friends"&&friendReqs>0)||(k==="updates"&&S&&(S.seenVer||0)<GAME_VERSION)?'<span class="dot"></span>':""}</button>`; }).join("");
  const html2=html;
  if($("nav").innerHTML!==html2) $("nav").innerHTML=html2;
}
$("nav").addEventListener("click",e=>{const b=e.target.closest("button[data-v]"); if(!b) return;
  if(!ALWAYS_TABS.includes(b.dataset.v) && !lvOpen(b.dataset.v)){ sfx("bad"); toast(`🔒 <b>Level up to ${G.unlockLevel(b.dataset.v)} to unlock this tab!</b>`); return; }
  if(sleeping && SLEEP_TABS.includes(b.dataset.v)){ sfx("bad"); toast(sleepMsg()); return; }
  go(b.dataset.v);});
function go(v){
  if(SAFE && v==="chat") v="spin";
  if(sleeping && SLEEP_TABS.includes(v)) v="spin";
  if(S && !ALWAYS_TABS.includes(v) && !lvOpen(v)) v="spin";
  if(v!=="chat" && chatUnsub){ chatUnsub(); chatUnsub=null; }
  view=v; if(location.hash!=="#"+v) history.replaceState(null,"","#"+v);
  document.querySelectorAll(".view").forEach(s=>s.hidden=s.id!=="v-"+v);
  renderNav(); renderView(); window.scrollTo({top:0});
}
function renderView(){ ({spin:renderSpin,machines:renderMachines,inventory:renderInv,crafter:renderCrafter,pets:renderPets,shop:renderShop,chat:renderChat,trade:renderTrade,friends:renderFriends,collection:renderColl,rebirth:renderRebirth,daily:renderDaily,xmas:renderXmas,leaderboards:renderLB,achievements:renderAch,profile:renderProfile,settings:renderSettings,rules:renderRules,updates:renderUpdates})[view](); }

/* ---------- top bar ---------- */
let shownMoney=0, moneyRaf=0;
/* ---------- LEVELS & XP (Update 12) ---------- */
const lvOpen=k=>!S || G.isUnlocked(S,k);
const ALWAYS_TABS=["spin","inventory","settings","rules","updates","leaderboards","profile","xmas"];
function gainXp(n){ if(!S||!n) return; G.addXp(S,n); renderXp(); }
let lastLv=0, lvQueue=[];
const TAB_TIPS={
  machines:"🏭 <b>Machines</b>: buy better machines with more luck. Higher machines give rarer items!",
  auto:"🔄 <b>Auto Spin</b>: the game spins for you! Tip: turn on <b>Anti-Stop</b> and <b>Show what rarity you got</b> in the Auto Spin settings.",
  daily:"🎁 <b>Daily Rewards</b>: free rewards every day. Come back every day for a bigger streak!",
  profile:"😎 <b>Profile</b>: pick your avatar, banner and title.",
  collection:"📖 <b>Collection</b>: see every item in the game. Collecting more gives you extra luck!",
  achievements:"🏆 <b>Achievements</b>: goals with rewards like free spins and titles.",
  shop:"🥤 <b>Shop</b>: buy sodas for extra luck. It restocks every 5 minutes!",
  leaderboards:"🏅 <b>Leaderboards</b>: see the best players in the world.",
  rebirth:"🔁 <b>Rebirth</b>: start over, but with more luck and money forever.",
  friends:"👥 <b>Friends</b>: add friends and see what they're doing.",
  trade:"🤝 <b>Trade</b>: swap items with other players.",
  chat:"💬 <b>Chat</b>: talk with other players.",
  crafter:"🔨 <b>Crafter</b>: combine 2 items into a rarer one.",
  pets:"🐾 <b>Spin Pets</b>: pets that boost your luck and money.",
};
function renderXp(){
  if(!S) return; const x=G.xpLevel(S.xp);
  $("lvNum").textContent=x.level; $("lvNum2").textContent=x.level; $("xpTxt").textContent=x.into.toLocaleString("en-US")+" / "+x.need.toLocaleString("en-US")+" XP";
  $("lvRing").style.setProperty("--p",Math.floor(x.into/x.need*100)+"%");
  if(lastLv && x.level>lastLv){ lvQueue.push([lastLv,x.level]); showLevelUp(); }
  lastLv=x.level; renderGoal();
}
let lvShowing=false, lvGoTo=null;
function showLevelUp(){
  if(lvShowing||!lvQueue.length) return;
  if(revealOpen || !$("blackout").hidden || !$("tutAsk").hidden || tutI>=0){ setTimeout(showLevelUp,1200); return; }   // wait for reveals and the tutorial
  const [from,to]=lvQueue.shift(); lvShowing=true;
  const un=G.LEVEL_UNLOCKS.filter(u=>u.lv>from&&u.lv<=to&&!(SAFE&&u.k==="chat")&&(u.k!=="chat"||G.FEATURES.u11));
  if(S.settings.antiLevel){   // Anti-Level-Stop: small message only, the game keeps going
    sfx("win",4); toast(`<b>⭐ You leveled up! Level ${to}</b>${un.length?"<br>🔓 Unlocked: "+un.map(u=>esc(u.n)).join(", "):""}`);
    $("tbLvl").classList.remove("pop"); void $("tbLvl").offsetWidth; $("tbLvl").classList.add("pop");
    renderNav(); if(view==="spin") renderSpin(); un.forEach(u=>flashEl(document.querySelector(`#nav [data-v="${u.k}"]`)));
    lvShowing=false; setTimeout(showLevelUp,300); return;
  }
  $("lvTo").textContent=to;
  $("lvUn").innerHTML=un.length?un.map(u=>`<div>🔓 ${TAB_TIPS[u.k]||esc(u.n)}</div>`).join(""):`<div>⭐ Keep going! Next unlock: <b>${esc(nextUnlock()?nextUnlock().n:"everything is unlocked")}</b>${nextUnlock()?" at Level "+nextUnlock().lv:""}.</div>`;
  lvGoTo=un.length?un[0].k:null; $("lvShow").hidden=!lvGoTo;
  $("lvOvl").hidden=false; sfx("win",6); confetti(120,["#ffd54a","#ff9f1c","#fff"]);
  $("tbLvl").classList.remove("pop"); void $("tbLvl").offsetWidth; $("tbLvl").classList.add("pop");
  renderNav(); if(view==="spin") renderSpin();
}
function closeLevelUp(){ $("lvOvl").hidden=true; lvShowing=false; setTimeout(showLevelUp,400); continueAuto(); }
$("lvOk").addEventListener("click",closeLevelUp);
$("lvShow").addEventListener("click",()=>{ const k=lvGoTo; closeLevelUp(); stopAuto();
  if(k==="auto"){ go("spin"); const b=$("autoBox"); b.open=true; b.scrollIntoView({block:"center",behavior:"smooth"}); flashEl($("autoBtn")); return; }
  go(k); const t=document.querySelector(`#nav [data-v="${k}"]`); if(t) flashEl(t); });
function flashEl(el){ if(!el) return; el.classList.remove("newTab"); void el.offsetWidth; el.classList.add("newTab"); setTimeout(()=>el.classList.remove("newTab"),6000); }
function nextUnlock(){ const lv=G.xpLevel(S.xp).level; return G.LEVEL_UNLOCKS.find(u=>u.lv>lv&&!(SAFE&&u.k==="chat")&&(u.k!=="chat"||G.FEATURES.u11)); }
// the goal bar: always shows what to do next
function renderGoal(){
  if(!S) return; const el=$("goalBar"); let txt="", have=0, need=1, num="";
  const nxtM=MACHINES.findIndex((m,i)=>!S.unlocked.includes(i)), lvx=G.xpLevel(S.xp);
  if(S.stats.spins===0){ txt="🎯 <b>Goal:</b> Click <b>SPIN</b> to get your first item!"; have=0; need=1; }
  else if(!lvOpen("machines")){ txt=`🎯 <b>Goal:</b> Reach <b>Level ${G.unlockLevel("machines")}</b> to unlock Machines`; have=lvx.into; need=lvx.need; num=`${have} / ${need} XP`; }
  else if(nxtM>0 && nxtM<MACHINES.length && (MACHINES[nxtM].rebirth||0)<=S.rebirths){ const M=MACHINES[nxtM];
    txt=`🎯 <b>Goal:</b> Unlock <b>Machine #${nxtM+1} ${esc(M.name)}</b>`; have=Math.min(S.money,M.unlock); need=M.unlock; num=`${fmt(have)} / ${fmt(need)}`;
    if(S.money>=M.unlock) txt+=" ✅ You can buy it now in <b>Machines</b>!"; }
  else if(nxtM>0 && nxtM<MACHINES.length){ txt=`🎯 <b>Goal:</b> Rebirth to unlock Machine #${nxtM+1}`; have=S.rebirths; need=MACHINES[nxtM].rebirth; num=`${have} / ${need} rebirths`; }
  else { const nu=nextUnlock(); if(nu){ txt=`🎯 <b>Goal:</b> Reach <b>Level ${nu.lv}</b> to unlock ${esc(nu.n)}`; have=lvx.into; need=lvx.need; num=`${have} / ${need} XP`; } else { txt="🏆 <b>Goal:</b> Find all 28 rarities!"; have=S.stats.best; need=27; num=`${TIERS[S.stats.best].n}`; } }
  el.hidden=false; el.innerHTML=`<span class="gt">${txt}</span><span class="gbar"><i style="width:${Math.max(2,Math.min(100,have/need*100))}%"></i></span><span class="gnum">${num}</span>`;
}
// coins fly from a button to your money
function coinBurst(fromEl){
  if(!fromEl||S.settings.reduce) { $("tbMoney").classList.remove("bump"); void $("tbMoney").offsetWidth; $("tbMoney").classList.add("bump"); return; }
  const a=fromEl.getBoundingClientRect(), b=$("tbMoney").getBoundingClientRect();
  for(let i=0;i<8;i++){ const c=document.createElement("span"); c.className="coinFly"; c.textContent="🪙";
    c.style.left=(a.left+a.width/2-11+(Math.random()*30-15))+"px"; c.style.top=(a.top+a.height/2-11+(Math.random()*20-10))+"px"; document.body.appendChild(c);
    setTimeout(()=>{ c.style.transform=`translate(${b.left+b.width/2-(a.left+a.width/2)}px,${b.top+b.height/2-(a.top+a.height/2)}px) scale(.6)`; c.style.opacity=".2"; },30+i*45);
    setTimeout(()=>c.remove(),950+i*45); }
  setTimeout(()=>{ $("tbMoney").classList.remove("bump"); void $("tbMoney").offsetWidth; $("tbMoney").classList.add("bump"); },800);
}
// playing time: +5 XP every minute you play
setInterval(()=>{ if(S && document.visibilityState==="visible" && view && Date.now()-lastAct<120000) gainXp(5); },60000);
let lastAct=Date.now(); ["click","keydown"].forEach(ev=>document.addEventListener(ev,()=>{ lastAct=Date.now(); },true));

function renderTop(){
  $("tbNick").innerHTML=esc(S.nick)+tagFor(S.nick); renderAdminBtn(); $("tbTitle").textContent=S.title; $("tbAvatar").innerHTML=pfpHTML(net&&net.myUid(),S.avatar,34);
  $("tbFree").textContent=S.free+" free spin"+(S.free===1?"":"s");
  const now=Date.now(), lb=G.luckBonus(S,now), bm=G.boostMult(S,now);
  const sm=G.sodaMult(S,now);
  $("tbLuck").textContent="Luck x"+(+lb.toFixed(2))+(bm>1?" ("+bm+"x boost "+Math.ceil((S.boost.until-now)/60000)+"m)":"")+(sm>1?" 🥤":"");
  if(!moneyRaf) moneyRaf=requestAnimationFrame(tickMoney);
  const lv=G.xpLevel(S.xp).level;
  const own=false, show=(id,ok)=>{ $(id).style.display=ok?"":"none"; };
  show("tbFree",lv>=2||own); show("tbLuck",lv>=4||own); show("tbOnline",lv>=3||own); show("cabStats",lv>=4||own);
  renderXp();
}
function tickMoney(){
  const d=S.money-shownMoney;
  shownMoney = Math.abs(d)<1 || S.settings.reduce ? S.money : shownMoney+d*.18;
  $("tbMoney").textContent=fmt(shownMoney);
  moneyRaf = shownMoney!==S.money ? requestAnimationFrame(tickMoney) : 0;
}

/* ---------- SPIN ---------- */
let spinning=false, autoOn=false, recent=[], revealOpen=false;
function machineVars(el,M){ el.style.setProperty("--h",M.hue); el.style.setProperty("--h2",M.hue2); }
const fastAuto=()=>autoOn && (S.settings.autoSpeed??50)>=70;   // 70-100% speed: smooth fast mode
function renderSpin(){
  const M=MACHINES[S.machine], cab=$("cab");
  machineVars(cab,M); cab.className="cab "+M.frame;
  $("stage").className="stage a-"+M.anim+(spinning||fastAuto()?" spinning":"");
  $("mName").textContent=M.name;
  $("mSub").textContent="Machine #"+(M.i+1)+" · "+M.anim+" spin";
  $("mSelect").innerHTML=S.unlocked.slice().sort((a,b)=>a-b).map(i=>`<option value="${i}" ${i===S.machine?"selected":""}>#${i+1} ${esc(MACHINES[i].name)}</option>`).join("");
  $("orbit").innerHTML=[0,1,2,3,4,5].map(k=>`<span style="transform:rotate(${k*60}deg) translateY(-110px)"></span>`).join("");
  const now=Date.now(), luck=G.effLuck(S,S.machine,now);
  $("cabStats").innerHTML=`<span class="pill">Price ${M.price===0?"FREE":fmt(M.price)}</span><span class="pill">Luck ${M.luck}x</span><span class="pill">Your luck ${+luck.toFixed(1)}x</span>`;
  updateSpinBtn();
  const dist=G.machineDist(S.machine,luck);
  const lvS=G.xpLevel(S.xp).level, own=false;
  $("pityBox").hidden=!G.FEATURES.u11 || (lvS<5&&!own); $("fsBox").hidden=lvS<2&&!own; $("autoBox").hidden=!lvOpen("auto"); $("oddsBox").hidden=lvS<4&&!own;
  if(G.FEATURES.u11){ const pt=G.pityTier(dist), pc=S.pity[S.machine]||0;
    $("pityFill").style.width=Math.min(100,pc/G.PITY_SPINS*100)+"%";
    $("pityTxt").innerHTML=`<b>${pc.toLocaleString("en-US")} / ${G.PITY_SPINS.toLocaleString("en-US")}</b> → <b>guaranteed</b> <span class="tname t${pt}">${TIERS[pt].n}</span> or better!`; }
  renderFreeBox();
  $("oddsBody").innerHTML=dist.slice(0,G.maxRollTier()+1).map((p,t)=>`<tr class="t${t}"><td><span class="tname">${TIERS[t].n}</span></td><td>${oneIn(p)}</td><td>${(p*100<0.01?"<0.01":(p*100).toFixed(2))}%</td></tr>`).join("");
  $("stopSel").innerHTML=TIERS.slice(0,G.maxRollTier()+1).map((t,i)=>`<option value="${i}" ${S.auto.stop===i?"selected":""}>${t.n} or better</option>`).join("")+`<option value="99" ${S.auto.stop===99?"selected":""}>Never stop for items</option>`;
  $("autoSell").innerHTML=TIERS.slice(0,G.maxRollTier()+1).map((t,i)=>`<label class="t${i}"><input type="checkbox" data-t="${i}" ${S.auto.sell[i]?"checked":""}><span class="tname">${t.n}</span></label>`).join("");
  renderRecent();
}
// small update after each Auto Spin (the full renderSpin rebuilds lists like the 600 machines, which flickers at high speed)
function renderSpinLight(){
  const M=MACHINES[S.machine], luck=G.effLuck(S,S.machine,Date.now());
  const cs=`<span class="pill">Price ${M.price===0?"FREE":fmt(M.price)}</span><span class="pill">Luck ${M.luck}x</span><span class="pill">Your luck ${+luck.toFixed(1)}x</span>`;
  if($("cabStats").innerHTML!==cs) $("cabStats").innerHTML=cs;
  if(G.FEATURES.u11){ const pc=S.pity[S.machine]||0; $("pityFill").style.width=Math.min(100,pc/G.PITY_SPINS*100)+"%";
    const b=$("pityTxt").querySelector("b"); if(b) b.textContent=pc.toLocaleString("en-US")+" / "+G.PITY_SPINS.toLocaleString("en-US"); }
  $("fsCount").textContent=S.free.toLocaleString("en-US");
  updateSpinBtn();
}
function renderFreeBox(){
  $("fsCount").textContent=S.free.toLocaleString("en-US"); $("useFree").checked=!!S.useFree;
  $("fsTxt").innerHTML = MACHINES[S.machine].price===0 ? "Classic is always free, so free spins aren't used here."
    : S.useFree ? '<b style="color:var(--good)">ON:</b> your spins use free spins. They only give <span class="tname t0">Common</span> to <span class="tname t3">Epic</span>.'
    : '<b style="color:var(--bad)">OFF:</b> you pay money for spins and can get every rarity.';
}
$("useFree").addEventListener("change",e=>{
  if(!e.target.checked){ S.useFree=false; save(); renderFreeBox(); updateSpinBtn(); return; }
  if(S.settings.noFreeWarn){ S.useFree=true; save(); renderFreeBox(); updateSpinBtn(); return; }
  e.target.checked=false;
  openModal(`<h2 style="color:#ffc53d">⚠️ Be careful!</h2><p>Free spins only give <span class="tname t0">Common</span> to <span class="tname t3">Epic</span>. Are you sure you want to use free spins?</p>
    <label class="agree" style="margin:12px 0" for="fwNo"><input type="checkbox" id="fwNo"> Don't show this again</label>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn green" id="fwYes" style="flex:1">I'm sure</button><button class="btn red" data-close style="flex:1">Not sure</button></div>`);
});
document.addEventListener("click",e=>{ if(e.target.id!=="fwYes") return; if($("fwNo").checked) S.settings.noFreeWarn=true; S.useFree=true; save(); closeModal(); renderFreeBox(); updateSpinBtn(); });
function updateSpinBtn(){
  const M=MACHINES[S.machine], free=S.useFree&&S.free>0&&!(G.WORLD.free||(S.adminFx&&S.adminFx.inf));
  $("spinBtn").textContent = M.price===0 ? "SPIN · FREE" : free ? "SPIN (free spin)" : "SPIN "+fmt(M.price);
  $("spinBtn").disabled = spinning || !G.canAfford(S,S.machine);
  const autoOk=lvOpen("auto");
  $("autoBtn").textContent = autoOn ? "Stop" : autoOk ? "Auto Spin" : "🔒 Auto Spin · Level "+G.unlockLevel("auto");
  $("autoBtn").className = "btn "+(autoOn?"red":"")+(autoOk?"":" lockBtn");
  const bk=G.isBankrupt(S); $("emerg").classList.toggle("show",bk);
  if(bk){ const w=Math.max(0,Math.ceil((30000-(Date.now()-S.lastEmergency))/1000)); $("emergWait").textContent=w>0?"Ready in "+w+"s":""; $("emergBtn").disabled=w>0; }
}
setInterval(()=>{ if(S&&view==="spin") updateSpinBtn(); if(S) renderTop(); },1000);
function renderRecent(){
  $("recent").innerHTML = recent.length ? recent.map(r=>`<div class="t${r.t}">${art(r)}<span class="tname">${esc(r.name)}</span><span class="p">${fmt(r.price)}${r.sold?" · sold":""}</span></div>`).join("") : '<span class="muted">Nothing yet.</span>';
}
function slotShow(it,meta){
  $("slot").className="slot t"+it.t;
  $("slot").innerHTML=`${art(it)}<div class="nm"><span class="tname">${esc(it.name)}</span></div><div class="meta">${meta||""}</div>`;
}
const POOL=ITEMS.filter(i=>!i.ex&&i.t<=5);
function doSpin(opts){
  if(spinning||revealOpen||BLOCKED||!$("rulesOvl").hidden) return;
  opts=opts||{};
  const now=Date.now();
  let r = opts.emergency ? G.emergencySpin(S,now) : G.spin(S,now,{autoSell:autoOn});
  // Turbo III to X: Auto Spin does several spins at once
  let batch=1;
  if(r.ok && autoOn && !opts.emergency){ const n=G.turboBatch(S);
    for(let k=1;k<n;k++){ const r2=G.spin(S,now,{autoSell:true}); if(!r2.ok) break; batch++;
      recent.unshift({...r2.item,sold:r2.autoSold}); maybeAnnounce(r2.item,G.machineDist(S.machine,G.effLuck(S,S.machine,now)));
      if(r2.tier>r.tier||(r2.tier===r.tier&&r2.item.price>r.item.price)) r={...r2,guaranteed:r2.guaranteed||r.guaranteed}; } }
  if(!r.ok){ if(r.reason==="money"){ sfx("bad"); toast("Not enough money. Sell items or pick a cheaper machine."); stopAuto(); } updateSpinBtn(); return; }
  if(opts.emergency) renderSpin();
  const M=MACHINES[S.machine];
  spinning=true; $("stage").classList.add("spinning"); $("stage").classList.remove("landed"); updateSpinBtn();
  const sp=Math.min((S.settings.autoSpeed??50), G.maxSpeed(S))/100;
  const dur = S.settings.reduce ? 60 : autoOn ? Math.round(sp<=1 ? 700-630*sp : 70/sp) : 900;
  const slowSpin=!autoOn && !S.settings.reduce;   // a manual spin builds up: fast, then slower and slower
  const realDur = slowSpin ? 1500 : dur;
  let iv=null;
  if(slowSpin){ $("stage").classList.add("charging"); let tt=0, gap=55; const step=()=>{ if(!spinning) return; const f=POOL[Math.floor(Math.random()*POOL.length)]; slotShow(f,""); sfx("tick"); tt+=gap; gap=Math.min(260,gap*1.13); if(tt+gap<realDur-40) iv=setTimeout(step,gap); }; step(); }
  else iv=setInterval(()=>{ const f=POOL[Math.floor(Math.random()*POOL.length)]; slotShow(f,""); sfx("tick"); }, 70);
  renderTop();
  setTimeout(()=>{
    clearInterval(iv); clearTimeout(iv); spinning=false; $("stage").classList.remove("charging");
    const st=$("stage"), fast=fastAuto();   // fast Auto Spin (70-100%): no flashing between spins
    if(!fast) st.classList.remove("spinning");
    if(!fast) st.classList.add("landed");
    const it=r.item, dist=G.machineDist(S.machine,G.effLuck(S,S.machine,now));
    slotShow(it, `${TIERS[it.t].n} · ${oneIn(dist[it.t]*it.w)} · ${fmt(it.price)}${r.autoSold?" · auto-sold":""}${r.full?" (inventory full)":""}${r.usedFree?" · free spin":""}${r.guaranteed?" · PITY!":""}${batch>1?" · best of "+batch+" spins":""}`);
    recent.unshift({...it,sold:r.autoSold}); recent=recent.slice(0,15); renderRecent();
    sfx("win",it.t);
    if(autoOn && it.t>=2 && (S.settings.antiStop || (S.settings.rarityPop && (S.settings.autoSpeed??50)>=70))) rarityPop(it.t);
    if(!fastAuto() && !S.settings.reduce && it.t>=1){ const bu=$("burst"); bu.style.setProperty("--bc",TIERS[it.t].c); bu.classList.remove("go"); void bu.offsetWidth; bu.classList.add("go");
      if(it.t>=2){ const tag=document.createElement("div"); tag.className="tierTag"; tag.style.setProperty("--tc",TIERS[it.t].c); tag.textContent=TIERS[it.t].n.toUpperCase()+"!"; $("slot").prepend(tag); } }
    if(r.mut!=null) showMut(it,r.mut);
    afterSpin(r,dist);
  }, realDur);
}
let annLast=0, annBest=null, annT=0;
function maybeAnnounce(it,dist){
  if(it.t<4) return;
  const p=dist[it.t]*it.w; if(it.t<6 && p>1/2000) return;    // only things that are rare on this machine
  if(G.MACHINES[S.machine].luck>1e4 && p>1/1000) return;
  const a={nick:S.nick, itemId:it.id, tier:it.t, odds:oneIn(p), machine:MACHINES[S.machine].name, value:it.price};
  if(!annBest || a.tier>annBest.tier || (a.tier===annBest.tier && a.value>annBest.value)) annBest=a;
  const send=()=>{ if(SAFE){ annBest=null; return; } if(!annBest) return; const x=annBest; annBest=null; annLast=Date.now(); net.announce(x).catch(e=>console.warn(e)); };
  const wait=20000-(Date.now()-annLast);
  if(wait<=0) send(); else { clearTimeout(annT); annT=setTimeout(send,wait); }
}
function afterSpin(r,dist){
  const it=r.item;
  gainXp(1 + (S.found[it.id]===1?10:0) + (it.t>=8 && !(S.tierSeen&&S.tierSeen[it.t])?25:0));   // XP: spin +1, new item +10, new big rarity +25
  // first time EVER finding this rarity (Impossible and up)? Then it always gets the big screen
  S.tierSeen=S.tierSeen||{}; const firstTime=it.t>=8 && !S.tierSeen[it.t]; if(it.t>=8) S.tierSeen[it.t]=1;
  r.firstTime=firstTime;
  maybeAnnounce(it,dist);
  // rare for THIS machine (on high machines, Impossible can be common)
  const chance=dist?dist[it.t]:0, rareHere=true;   // Anti-Stop OFF = always the reveal (Anti-Stop ON = no big screens)
  if(it.t>=4 && rareHere && Date.now()-lastPub>60000) publishNow();   // at most once a minute (saves Firebase writes)
  const ach=G.checkAch(S); ach.forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`));
  const cr=G.checkCollection(S); cr.forEach(i=>toast(`<b>Collection ${Math.round(COLL_MILESTONES[i][0]*100)}%!</b> Reward: ${COLL_MILESTONES[i][1]}`));
  save(); renderTop(); renderNav();
  const nonStop = autoOn && S.settings.antiStop;   // Anti-Stop: keep spinning, no big popups
  const stopHere = autoOn && !nonStop && it.t>=S.auto.stop;
  if(stopHere) stopAuto("Auto Spin stopped: you got "+TIERS[it.t].n+"!");
  if(it.t>=6 && !nonStop) showReveal(it,dist,r);
  else{
    const notable=it.t>=4 && chance<=0.02;   // only celebrate things that are at least 1 in 50 on this machine
    if(nonStop && notable){ toast(`<b>${TIERS[it.t].n}!</b> ${esc(it.name)} · ${oneIn(dist[it.t]*it.w)}`,it.t); }
    else if(notable){ toast(`<b>${TIERS[it.t].n}!</b> ${esc(it.name)} · ${oneIn(dist[it.t]*it.w)}`,it.t); confetti(it.t===4?80:140,[TIERS[it.t].c,"#fff","#ffe9a8"]); if(it.t===5) shake(); }
    if(view==="spin") (fastAuto() ? renderSpinLight() : renderSpin());
    continueAuto();
  }
}
let popT=0;
let popTier=-1, popAt=0;
function rarityPop(t){
  const el=$("rarPop"), showing=!el.hidden && Date.now()-popAt<1500;
  if(showing && t<=popTier && Date.now()-popAt<700) return;   // same or lower rarity right after: keep the current popup (no flashing)
  const bounce=!showing || t>popTier; popTier=t; popAt=Date.now();
  el.className="rpop t"+t; el.textContent="You got "+TIERS[t].n.toUpperCase()+"!";
  el.hidden=false; if(bounce){ el.style.animation="none"; void el.offsetWidth; el.style.animation=""; }
  clearTimeout(popT); popT=setTimeout(()=>{ el.hidden=true; },1500);
}
function rwText(rw){ return [rw.money?"+"+fmt(rw.money):"", rw.free?"+"+rw.free+" free spins":"", rw.title?'Title "'+esc(rw.title)+'"':""].filter(Boolean).join(", "); }
function continueAuto(){
  if(!autoOn) return;
  if(!G.canAfford(S,S.machine)){ stopAuto("Auto Spin stopped: out of money."); return; }
  setTimeout(()=>{ if(autoOn) doSpin(); }, S.settings.reduce?120:autoGap());
}
function autoGap(){ const sp=Math.min((S.settings.autoSpeed??50), G.maxSpeed(S))/100; return Math.round(sp<=1 ? 400-360*sp : 40/sp); }
function stopAuto(msg){ if(autoOn&&msg) toast(msg); autoOn=false; if(S){ updateSpinBtn(); if(!spinning) $("stage").classList.remove("spinning"); } }
$("spinBtn").addEventListener("click",()=>{ sfx("click"); doSpin(); });
$("autoBtn").addEventListener("click",()=>{ if(!autoOn && !lvOpen("auto")){ sfx("bad"); toast(`🔒 Auto Spin unlocks at <b>Level ${G.unlockLevel("auto")}</b>. Spin to get XP!`); return; } sfx("click"); if(autoOn){ stopAuto(); return; } if(!G.canAfford(S,S.machine)){ toast("You can't afford this machine right now."); return;} autoOn=true; updateSpinBtn(); doSpin(); });
$("emergBtn").addEventListener("click",()=>{ const r=G.isBankrupt(S); if(r) doSpin({emergency:true}); });
function setMachine(i){ if(!S.unlocked.includes(i)) return; stopAuto(); S.machine=i; save(); renderSpin(); }
$("mSelect").addEventListener("change",e=>setMachine(+e.target.value));
$("mPrev").addEventListener("click",()=>{ const u=S.unlocked.slice().sort((a,b)=>a-b), k=u.indexOf(S.machine); setMachine(u[(k-1+u.length)%u.length]); });
$("mNext").addEventListener("click",()=>{ const u=S.unlocked.slice().sort((a,b)=>a-b), k=u.indexOf(S.machine); setMachine(u[(k+1)%u.length]); });
$("stopSel").addEventListener("change",e=>{ S.auto.stop=+e.target.value; save(); });
$("autoSell").addEventListener("change",e=>{ const c=e.target.closest("input[data-t]"); if(!c) return; S.auto.sell[+c.dataset.t]=c.checked; save(); });

/* ---------- reveal (Divine and up) ---------- */
function showReveal(it,dist,r){
  revealOpen=true;
  const odds=r.oddsText||oneIn(dist[it.t]*it.w), where=r.where||MACHINES[S.machine].name;
  const html=`<div class="card"><div class="tn tname t${it.t}">${TIERS[it.t].n.toUpperCase()}</div>${art(it)}<h2>${esc(it.name)}</h2>
    <p class="muted" style="margin:0 0 6px">${esc(it.desc)}</p>
    <p style="margin:0"><b>${odds}</b> ${r.where?"in":"on"} ${esc(where)} · sells for <b>${fmt(it.price)}</b>${r.autoSold?" (auto-sold)":""}</p>
    <button class="btn acc" id="revOk" style="margin-top:18px;min-width:180px">Continue</button></div>`;
  const box=$("revealBox"), ov=$("reveal");
  const open=()=>{ box.className="reveal t"+it.t; box.innerHTML=html; ov.hidden=false; $("revOk").focus();
    confetti(it.t>=8?320:200,[TIERS[it.t].c,"#fff","#ff5f6d","#5bff9c","#4fc3ff"]); shake(); sfx("win",it.t); };
  if(it.t>=8){   // the big black screen only for things that are REALLY rare here
    musicPaused=true; const bo=$("blackout"), msg=$("boMsg");
    msg.textContent = it.t===27 ? "MIESKOOOOO!!!! YOU FOUND THE LAST RARITY. YOU BEAT THE GAME." : it.t===22 ? "⛷️ IBSKI IS COMING DOWN THE MOUNTAIN..." : it.t===26 ? "ULTIMATE. ALMOST THE END..." : it.t>=17 ? TIERS[it.t].n.toUpperCase()+"... THIS SHOULDN'T EXIST." : it.t===16 ? "ABTINIUM. THE RAREST THING THAT EXISTS." : it.t===15 ? "THE GODS ARE WATCHING..." : it.t===14 ? "THIS IS THE END. OMEGA." : it.t===13 ? "IT NEVER ENDS..." : it.t===12 ? "THE STARS ARE ALIGNING..." : it.t===11 ? "A HOLY LIGHT SHINES ON YOU..." : it.t===10 ? "EDE!!!! EDE!!!! EDE!!!!" : it.t===9 ? "SOMETHING IS WATCHING YOU." : "YOU WEREN'T SUPPOSED TO GET THIS.";
    bo.className="blackout"+(it.t>=12?" b"+it.t:it.t===11?" holy":it.t===10?" ede":"");
    bo.hidden=false; msg.classList.remove("show"); sfx("mystery"); shake();
    if(it.t===27){   // MIESKOOOOO!!!!: letters crash down one by one in front of a rainbow swirl
      msg.innerHTML=`<div class="mies">${[..."MIESKOOOOO!!!!"].map((c,i)=>`<span style="--i:${i}">${c}</span>`).join("")}</div><div class="miesSub">YOU FOUND THE LAST RARITY.<br>YOU BEAT THE GAME.</div>`;
      setTimeout(()=>bo.classList.add("go"),300);
      [1300,2000,2700,3400].forEach(t=>setTimeout(shake,t));
      setTimeout(()=>{ bo.hidden=true; open(); confetti(500,["#ff00ff","#00ffff","#ffff00","#ff0080","#fff"]); }, S.settings.reduce?1500:7600);
      return;
    }
    setTimeout(()=>msg.classList.add("show"), S.settings.reduce?10:900);
    setTimeout(()=>{ bo.hidden=true; open(); }, S.settings.reduce?1500:5200);
  } else open();
}
document.addEventListener("click",e=>{
  if(e.target.id==="revOk"){ $("reveal").hidden=true; revealOpen=false; musicPaused=false; if(view==="spin") renderSpin(); continueAuto(); }
});

/* ---------- MACHINES ---------- */
let mPage=0, mQuery="", mOnlyMine=false;
function renderMachines(){
  const now=Date.now();
  let list=MACHINES.filter(M=>G.machineOpen(M.i));
  if(mQuery) list=list.filter(M=>M.name.toLowerCase().includes(mQuery)||String(M.i+1)===mQuery);
  if(mOnlyMine) list=list.filter(M=>S.unlocked.includes(M.i));
  const pages=Math.max(1,Math.ceil(list.length/50)); mPage=Math.min(mPage,pages-1);
  $("mPager").innerHTML=pages>1?`<button class="btn sm" data-mp="${mPage-1}" ${mPage===0?"disabled":""}>◀ Prev</button>`+Array.from({length:pages},(_,i)=>`<button class="btn sm ${i===mPage?"acc":""}" data-mp="${i}">${i*50+1}-${Math.min(list.length,(i+1)*50)}</button>`).join("")+`<button class="btn sm" data-mp="${mPage+1}" ${mPage>=pages-1?"disabled":""}>Next ▶</button>`:"";
  list=list.slice(mPage*50,(mPage+1)*50);
  $("mgrid").innerHTML=list.map(M=>{
    const un=S.unlocked.includes(M.i), dist=G.machineDist(M.i,M.luck*G.luckBonus(S,now)), needRb=S.rebirths<M.rebirth;
    const best=[4,5,6,7].map(t=>`<div class="mrow t${t}"><span class="tname">${TIERS[t].n}</span><b>${oneIn(dist[t])}</b></div>`).join("");
    const all=dist.slice(0,G.maxRollTier()+1).map((p,t)=>`<div class="mrow t${t}"><span class="tname">${TIERS[t].n}</span><b>${oneIn(p)}</b></div>`).join("");
    let btns;
    if(un) btns=`<button class="btn sm acc" data-go="${M.i}">Spin</button><button class="btn sm" data-auto="${M.i}">Auto Spin</button>`;
    else if(needRb) btns=`<button class="btn sm" disabled>Needs ${M.rebirth} rebirth${M.rebirth>1?"s":""}</button>`;
    else btns=`<button class="btn sm blue" data-unlock="${M.i}" ${S.money<M.unlock?"disabled":""}>Unlock ${fmt(M.unlock)}</button>`;
    return `<div class="mcard ${M.frame} ${un?"":"locked"} ${S.machine===M.i?"cur":""}" style="--h:${M.hue};--h2:${M.hue2}">
      <span class="mnum">#${M.i+1}</span><div class="mart">${M.anim.toUpperCase()} SPIN</div>
      <h3>${esc(M.name)}</h3>
      <div class="mrow"><span class="muted">Price per spin</span><b>${M.price===0?"FREE":fmt(M.price)}</b></div>${M.maxTier<9?`<div class="mrow"><span class="muted">Drops</span><b>Common to ${TIERS[M.maxTier].n} only</b></div>`:""}
      <div class="mrow"><span class="muted">Luck</span><b>${M.luck.toLocaleString("en-US")}x</b></div>
      ${best}
      <details><summary>All odds</summary>${all}</details>
      <div class="mbtns">${btns}</div></div>`;
  }).join("");
}
$("mPager").addEventListener("click",e=>{ const b=e.target.closest("[data-mp]"); if(!b) return; mPage=+b.dataset.mp; renderMachines(); window.scrollTo({top:0}); });
$("mSearch").addEventListener("input",e=>{ mQuery=e.target.value.trim().toLowerCase(); mPage=0; renderMachines(); });
$("mMine").addEventListener("change",e=>{ mOnlyMine=e.target.checked; mPage=0; renderMachines(); });
$("mgrid").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(b.dataset.unlock){ const r=G.unlockMachine(S,+b.dataset.unlock); if(r.ok){ gainXp(20); sfx("sell"); toast("<b>Unlocked "+esc(MACHINES[+b.dataset.unlock].name)+"!</b>"); G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); save(); renderTop(); renderMachines(); } }
  else if(b.dataset.go){ setMachine(+b.dataset.go); go("spin"); }
  else if(b.dataset.auto){ setMachine(+b.dataset.auto); go("spin"); $("autoBtn").click(); }
});

/* ---------- INVENTORY ---------- */
let sellArm=0;
function renderInv(){
  const f=$("invFilter");
  if(!f.options.length) f.innerHTML=`<option value="all">All rarities</option><option value="fav">Favorites</option><option value="lock">Locked</option>`+(U13?`<option value="mut">✨ Mutated</option>`:"")+TIERS.map((t,i)=>`<option value="${i}">${t.n}</option>`).join("");
  const q=$("invSearch").value.trim().toLowerCase(), fv=f.value, so=$("invSort").value;
  let rows=[];
  for(const [k,e] of Object.entries(S.inv)){ const it=ITEMS[+k], nq=e.q-G.mutSum(e);
    if(nq>0) rows.push({it,e,q:nq,val:it.price,mi:null});
    for(const i in (e.m||{})) if(e.m[i]>0){ const M=G.MUTATIONS[i]; rows.push({it,e,q:e.m[i],val:Math.round(it.price*M.m),mi:+i}); } }
  if(q) rows=rows.filter(r=>r.it.name.toLowerCase().includes(q)||(r.mi!=null&&G.MUTATIONS[r.mi].n.toLowerCase().includes(q)));
  if(fv==="fav") rows=rows.filter(r=>r.e.fav); else if(fv==="lock") rows=rows.filter(r=>r.e.lock); else if(fv==="mut") rows=rows.filter(r=>r.mi!=null); else if(fv!=="all") rows=rows.filter(r=>r.it.t===+fv);
  const cmp={rarity:(a,b)=>b.it.t-a.it.t||b.val-a.val, value:(a,b)=>b.val*b.q-a.val*a.q, date:(a,b)=>b.e.at-a.e.at, qty:(a,b)=>b.q-a.q}[so];
  rows.sort(cmp);
  $("invCount").textContent=G.invCount(S).toLocaleString("en-US")+" / "+G.capacity(S).toLocaleString("en-US")+" items";
  $("invValue").textContent="Total value "+fmt(G.invValue(S));
  $("invGrid").innerHTML = rows.length ? rows.map(({it,e,q,val,mi})=>mi!=null ? mutCard(it,e,q,val,mi) : `<div class="icard t${it.t}">
    <span class="qty">x${q}</span>
    <div class="tg"><button class="tgb" data-fav="${it.id}" aria-pressed="${e.fav}" aria-label="Favorite" title="Favorite">★</button><button class="tgb" data-lock="${it.id}" aria-pressed="${e.lock}" aria-label="Lock" title="Lock (can't be sold)">${e.lock?"🔒":"🔓"}</button></div>
    <button class="ic" data-info="${it.id}" aria-label="Item details">${art(it)}</button>
    <div class="nm">${esc(it.name)}</div>
    <div class="row"><span class="tname">${TIERS[it.t].n}</span><b>${fmt(it.price)}</b></div>
    <div class="acts"><button class="btn sm" data-sell="${it.id}" ${e.lock?"disabled":""}>Sell 1</button>${q>1?`<button class="btn sm" data-sellall="${it.id}" ${e.lock?"disabled":""}>Sell all ${q}</button>`:""}</div>
  </div>`).join("") : `<div class="empty" style="grid-column:1/-1">${Object.keys(S.inv).length?"No items match.":"Your inventory is empty. Go spin!"}</div>`;
}
["invSearch","invFilter","invSort"].forEach(id=>$(id).addEventListener("input",renderInv));
$("invGrid").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return;
  const d=b.dataset;
  if(d.fav){ const x=S.inv[d.fav]; x.fav=!x.fav; }
  else if(d.lock){ const x=S.inv[d.lock]; x.lock=!x.lock; G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); }
  else if(d.sell){ const g=G.sell(S,+d.sell,1); if(g){ sfx("sell"); toast("Sold for "+fmt(g)+" · +1 XP"); gainXp(1); coinBurst(e.target); } }
  else if(d.msell){ const [id,mi]=d.msell.split(":").map(Number), g=G.sell(S,id,1,mi); if(g){ sfx("sell"); toast("Sold for "+fmt(g)+" · +1 XP"); gainXp(1); coinBurst(e.target); } }
  else if(d.sellall){ const x=S.inv[d.sellall], q=x.q-G.mutSum(x), g=G.sell(S,+d.sellall,q); if(g){ sfx("sell"); toast("Sold for "+fmt(g)+" · +"+Math.min(10,q)+" XP"); gainXp(Math.min(10,q)); coinBurst(e.target); } }
  else if(d.info){ itemInfo(+d.info); return; }
  G.checkAch(S); save(); renderTop(); renderInv(); renderNav();
});
$("sellAll").addEventListener("click",()=>{
  const fv=$("invFilter").value, filt = /^\d$/.test(fv) ? (it=>it.t===+fv) : null;
  if(Date.now()-sellArm>3000){ sellArm=Date.now(); $("sellAll").textContent="Click again to confirm"; setTimeout(()=>$("sellAll").textContent="Sell All",3000); return; }
  sellArm=0; $("sellAll").textContent="Sell All";
  const cnt=Object.values(S.inv).reduce((a,x)=>a+(x.lock||x.fav?0:x.q),0);
  const g=G.sellAll(S,filt); if(g){ sfx("sell"); const xp=Math.min(15,Math.max(1,Math.ceil(cnt/2))); toast("Sold everything (except locked and favorites) for <b>"+fmt(g)+"</b> · +"+xp+" XP"); gainXp(xp); coinBurst($("sellAll")); }
  G.checkAch(S); save(); renderTop(); renderInv(); renderNav();
});
function itemInfo(id){
  const it=ITEMS[id], n=S.found[id]||0, known=n>0;
  const p=it.ex?0:G.tierDist(1)[it.t]*it.w;
  openModal(`<div style="text-align:center" class="t${it.t}">${known?art(it):art(it,true)}<h2 style="margin:8px 0 4px">${known?esc(it.name):"???"}</h2>
    <div class="tname" style="margin-bottom:8px">${TIERS[it.t].n}</div>
    ${known?`<p class="muted">${esc(it.desc)}</p>`:`<p class="muted">Not discovered yet.</p>`}
    <p>${it.ex?"Exclusive item":"Base odds (1x luck): <b>"+oneIn(p)+"</b>"}<br>Sells for <b>${known?fmt(it.price):"?"}</b><br>Times obtained: <b>${n}</b></p>
    <button class="btn acc" data-close>Close</button></div>`);
}

/* ---------- modal ---------- */
function openModal(html){ $("modalBox").innerHTML=html; $("modal").hidden=false; const b=$("modalBox").querySelector("button"); if(b) b.focus(); }
function closeModal(){ $("modal").hidden=true; }
$("modal").addEventListener("click",e=>{ if(e.target.id==="modal"||e.target.closest("[data-close]")) closeModal(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape") closeModal(); });

/* ---------- COLLECTION ---------- */
function renderColl(){
  const nFound=Object.keys(S.found).filter(k=>ITEMS[+k]&&!ITEMS[+k].xmas).length, pct=G.collectionPct(S), nAll=ITEMS.filter(i=>!i.xmas).length;   // December items are in the Christmas tab
  const best=S.stats.bestId>=0?ITEMS[S.stats.bestId]:null;
  $("cstats").innerHTML=`<div class="panel"><span class="muted">Discovered</span><b>${nFound} / ${nAll}</b></div>
    <div class="panel"><span class="muted">Completion</span><b>${(pct*100).toFixed(1)}%</b></div>
    <div class="panel t${best?best.t:0}"><span class="muted">Rarest item</span><b class="tname" style="font-size:20px">${best?esc(best.name):"None yet"}</b></div>
    <div class="panel"><span class="muted">Collection luck bonus</span><b>+${Math.round(((1+G.collBonus(S))*(1+G.COLL_TIER_LUCK*(S.collTiers||[]).length)-1)*100)}%</b></div>`;
  $("cms").innerHTML=COLL_MILESTONES.map(([p,txt],i)=>`<span class="${S.collRewards.includes(i)?"got":""}">${Math.round(p*100)}%: ${txt}</span>`).join("");
  let html="";
  TIERS.forEach((t,ti)=>{
    if(ti>G.maxRollTier()) return;
    const list=ITEMS.filter(i=>i.t===ti&&!i.xmas), got=list.filter(i=>S.found[i.id]).length;
    const done=(S.collTiers||[]).includes(ti);
    html+=`<h2 class="t${ti}" style="font-size:22px;margin-top:8px"><span class="tname">${t.n}</span> <span class="muted" style="font-size:16px">${got}/${list.length}</span>${U13&&G.collTierCount(S,ti).all?`<span class="cRw ${done?"got":""}">${done?"✓ Complete: ":"Complete it: "}+2% luck, profile picture & banner</span>`:""}</h2>
      <div class="cgrid">${list.map(it=>{const n=S.found[it.id]||0; return `<button class="citem t${it.t} ${n?"":"unk"}" data-info="${it.id}">${art(it,!n)}<div class="n">${n?esc(it.name):"???"}</div><div class="muted">${n?"x"+n+" obtained":(it.ex?"Exclusive":"Not found")}</div></button>`}).join("")}</div>`;
  });
  if(U13){ const mf=S.mutFound||{};
    html+=`<h2 style="font-size:22px;margin-top:18px">✨ Mutations <span class="muted" style="font-size:16px">${Object.keys(mf).length}/${G.MUTATIONS.length}</span></h2>
      <p class="muted" style="margin:0 0 10px">Every spin has a 1 in 40 chance to give a mutated item. Mutated items are worth more, and Sell All never sells them.</p>
      <div class="mgrid">${G.MUTATIONS.map(M=>{ const n=mf[M.i]||0; return `<div class="mchip ${n?"":"unk"} fx-${M.fx}" style="--mc:${M.c}"><b>${n?esc(M.n):"???"}</b><span>x${M.m} value</span><small>${n?"Found "+n+"x":oneIn(G.mutOdds(M.i))}</small></div>`; }).join("")}</div>`; }
  $("cgroups").innerHTML=html;
}
$("cgroups").addEventListener("click",e=>{ const b=e.target.closest("[data-info]"); if(b) itemInfo(+b.dataset.info); });

/* ---------- REBIRTH ---------- */
function renderRebirth(){
  const need=G.rebirthCost(S.rebirths), n=S.rebirths+1;
  $("rbCount").textContent=S.rebirths;
  $("rbNeed").innerHTML=`Next rebirth needs <b>${fmt(need)}</b> (you have ${fmt(S.money)}).`;
  $("rbFill").style.width=Math.min(100,S.money/need*100)+"%";
  $("rbBtn").disabled=S.money<need;
  const titles=["Reborn","Twice Reborn","Thrice Reborn","Ascended","Eternal"];
  $("rbGet").innerHTML=`<li>Permanent luck: x${1+G.rbLuck()*S.rebirths} → <b>x${1+G.rbLuck()*n}</b></li>${G.FEATURES.u11?`<li>Sell money bonus: x${(1+0.25*S.rebirths).toFixed(2)} → <b>x${(1+0.25*n).toFixed(2)}</b></li><li>You keep machines <b>#1 to #${n*10}</b> unlocked</li>`:""}
    <li>Title: <b>${n<=5?titles[n-1]:"Reborn x"+n}</b></li>
    ${n<=5?`<li>Exclusive item: <b>Rebirth Crest ${["I","II","III","IV","V"][n-1]}</b></li><li>Unlocks the right to buy machine <b>#${45+n} ${esc(MACHINES[44+n].name)}</b></li>`:""}
    <li>Inventory space: ${G.capacity(S).toLocaleString("en-US")} → <b>${(G.capacity(S)+500).toLocaleString("en-US")}</b></li>`;
}
$("rbBtn").addEventListener("click",()=>{
  openModal(`<h2>Rebirth now?</h2><p>Your money, unlocked machines and every item that is <b>not locked</b> will be reset. Lock items in Inventory first if you want to keep them.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-close>Cancel</button><button class="btn acc" id="rbYes">Yes, rebirth</button></div>`);
});
document.addEventListener("click",e=>{
  if(e.target.id!=="rbYes") return;
  if(S.escrow){ closeModal(); toast("Finish your trade before rebirthing."); return; }
  stopAuto(); const r=G.rebirth(S); closeModal();
  if(r.ok){ gainXp(100); shownMoney=0; confetti(250,["#b14dff","#ff4fd8","#fff"]); shake(); sfx("win",7); toast("<b>Rebirth complete!</b> Luck is now x"+(1+G.REBIRTH_LUCK*S.rebirths)); G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); G.checkCollection(S); save(); renderTop(); renderNav(); renderRebirth(); }
});

/* ---------- DAILY ---------- */


/* ---------- Languages (Update 13): menus and buttons. Item and rarity names stay English for everyone. ---------- */
// English text -> [Svenska, Español, Deutsch, Français, Português, Türkçe]
const LANGS=["sv","es","de","fr","pt","tr"];
const I18N={
"Spin":["Snurra","Girar","Drehen","Tourner","Girar","Çevir"],
"Christmas":["Jul","Navidad","Weihnachten","Noël","Natal","Noel"],
"Machines":["Maskiner","Máquinas","Maschinen","Machines","Máquinas","Makineler"],
"Inventory":["Förråd","Inventario","Inventar","Inventaire","Inventário","Envanter"],
"Crafter":["Smedja","Taller","Schmiede","Atelier","Oficina","Zanaat"],
"Spin Pets":["Snurrdjur","Mascotas","Dreh-Haustiere","Animaux","Mascotes","Evcil Hayvanlar"],
"Shop":["Butik","Tienda","Laden","Boutique","Loja","Mağaza"],
"Trade":["Byten","Intercambio","Handel","Échange","Troca","Takas"],
"Friends":["Vänner","Amigos","Freunde","Amis","Amigos","Arkadaşlar"],
"Collection":["Samling","Colección","Sammlung","Collection","Coleção","Koleksiyon"],
"Rebirth":["Återfödelse","Renacer","Wiedergeburt","Renaissance","Renascer","Yeniden Doğuş"],
"Daily Rewards":["Dagliga belöningar","Premios diarios","Tägliche Belohnungen","Récompenses quotidiennes","Recompensas diárias","Günlük Ödüller"],
"Leaderboards":["Topplistor","Clasificaciones","Bestenlisten","Classements","Classificações","Sıralamalar"],
"Achievements":["Prestationer","Logros","Erfolge","Succès","Conquistas","Başarımlar"],
"Profile":["Profil","Perfil","Profil","Profil","Perfil","Profil"],
"Settings":["Inställningar","Ajustes","Einstellungen","Paramètres","Configurações","Ayarlar"],
"Rules & Privacy":["Regler & integritet","Reglas y privacidad","Regeln & Datenschutz","Règles et confidentialité","Regras e privacidade","Kurallar ve Gizlilik"],
"Updates":["Uppdateringar","Novedades","Updates","Mises à jour","Atualizações","Güncellemeler"],
"Press SPIN":["Tryck på SPIN","Pulsa SPIN","Drück SPIN","Appuie sur SPIN","Aperte SPIN","SPIN'e bas"],
"It's free":["Det är gratis","Es gratis","Es ist kostenlos","C'est gratuit","É grátis","Ücretsiz"],
"Auto Spin":["Autosnurr","Giro automático","Auto-Dreh","Tour auto","Giro automático","Otomatik Çevir"],
"Stop":["Stopp","Parar","Stopp","Stop","Parar","Durdur"],
"Out of money":["Slut på pengar","¿Sin dinero","Kein Geld mehr","Plus d'argent","Sem dinheiro","Paran mı bitti"],
"Free emergency spin":["Gratis nödsnurr","Giro de emergencia gratis","Kostenloser Notfall-Dreh","Tour d'urgence gratuit","Giro de emergência grátis","Ücretsiz acil çevirme"],
"Pity meter":["Pity-mätare","Medidor de pity","Pity-Anzeige","Jauge de pitié","Medidor de pity","Acıma sayacı"],
"or better":["eller bättre","o mejor","oder besser","ou mieux","ou melhor","veya daha iyisi"],
"Free spins":["Gratissnurr","Giros gratis","Gratis-Drehs","Tours gratuits","Giros grátis","Ücretsiz çevirmeler"],
"Auto Spin settings":["Autosnurr-inställningar","Ajustes del giro automático","Auto-Dreh-Einstellungen","Réglages du tour auto","Configurações do giro automático","Otomatik çevirme ayarları"],
"Stop when I get":["Stoppa när jag får","Parar cuando consiga","Stoppen, wenn ich bekomme","Arrêter quand j'obtiens","Parar quando eu pegar","Şunu alınca dur"],
"Never stop for items":["Stoppa aldrig för föremål","Nunca parar por objetos","Nie für Items stoppen","Ne jamais s'arrêter","Nunca parar por itens","Eşyalar için asla durma"],
"Auto-sell":["Autosälj","Venta automática","Auto-Verkauf","Vente auto","Venda automática","Otomatik sat"],
"Recent spins":["Senaste snurr","Giros recientes","Letzte Drehs","Tours récents","Giros recentes","Son çevirmeler"],
"Nothing yet":["Inget än","Nada todavía","Noch nichts","Rien pour l'instant","Nada ainda","Henüz bir şey yok"],
"Odds":["Chanser","Probabilidades","Chancen","Chances","Chances","Olasılıklar"],
"All rarities":["Alla sällsyntheter","Todas las rarezas","Alle Seltenheiten","Toutes les raretés","Todas as raridades","Tüm nadirlikler"],
"Favorites":["Favoriter","Favoritos","Favoriten","Favoris","Favoritos","Favoriler"],
"Locked":["Låsta","Bloqueados","Gesperrt","Verrouillés","Bloqueados","Kilitli"],
"Mutated":["Muterade","Mutados","Mutiert","Mutés","Mutados","Mutasyonlu"],
"Sort: Rarity":["Sortera: sällsynthet","Ordenar: rareza","Sortieren: Seltenheit","Trier : rareté","Ordenar: raridade","Sırala: nadirlik"],
"Sort: Value":["Sortera: värde","Ordenar: valor","Sortieren: Wert","Trier : valeur","Ordenar: valor","Sırala: değer"],
"Sort: Newest":["Sortera: nyast","Ordenar: más nuevo","Sortieren: Neueste","Trier : plus récent","Ordenar: mais novo","Sırala: en yeni"],
"Sort: Quantity":["Sortera: antal","Ordenar: cantidad","Sortieren: Anzahl","Trier : quantité","Ordenar: quantidade","Sırala: miktar"],
"Sell All":["Sälj allt","Vender todo","Alles verkaufen","Tout vendre","Vender tudo","Hepsini sat"],
"Sell 1":["Sälj 1","Vender 1","1 verkaufen","Vendre 1","Vender 1","1 sat"],
"Click again to confirm":["Klicka igen för att bekräfta","Pulsa otra vez para confirmar","Nochmal klicken zum Bestätigen","Clique encore pour confirmer","Clique de novo para confirmar","Onaylamak için tekrar tıkla"],
"Your inventory is empty. Go spin":["Ditt förråd är tomt. Snurra","Tu inventario está vacío. ¡A girar","Dein Inventar ist leer. Los, dreh","Ton inventaire est vide. Va tourner","Seu inventário está vazio. Vá girar","Envanterin boş. Hadi çevir"],
"No items match":["Inga föremål matchar","Ningún objeto coincide","Keine passenden Items","Aucun objet trouvé","Nenhum item encontrado","Eşleşen eşya yok"],
"Daily Quests":["Dagliga uppdrag","Misiones diarias","Tägliche Quests","Quêtes quotidiennes","Missões diárias","Günlük Görevler"],
"Claim":["Hämta","Reclamar","Abholen","Récupérer","Resgatar","Al"],
"Claim today's reward":["Hämta dagens belöning","Reclamar el premio de hoy","Heutige Belohnung abholen","Récupérer la récompense du jour","Resgatar a recompensa de hoje","Bugünün ödülünü al"],
"Claimed":["Hämtad","Reclamado","Abgeholt","Récupéré","Resgatado","Alındı"],
"Done":["Klart","Hecho","Fertig","Fini","Feito","Tamam"],
"Not yet":["Inte än","Todavía no","Noch nicht","Pas encore","Ainda não","Henüz değil"],
"Nickname":["Smeknamn","Apodo","Spitzname","Pseudo","Apelido","Takma ad"],
"Save":["Spara","Guardar","Speichern","Enregistrer","Salvar","Kaydet"],
"Sound":["Ljud","Sonido","Sound","Son","Som","Ses"],
"Music":["Musik","Música","Musik","Musique","Música","Müzik"],
"Music volume":["Musikvolym","Volumen de música","Musiklautstärke","Volume de la musique","Volume da música","Müzik sesi"],
"Sound effects volume":["Ljudeffektvolym","Volumen de efectos","Effektlautstärke","Volume des effets","Volume dos efeitos","Efekt sesi"],
"Mute all sounds":["Stäng av allt ljud","Silenciar todo","Alles stummschalten","Couper tous les sons","Silenciar tudo","Tüm sesleri kapat"],
"Effects and look":["Effekter och utseende","Efectos y aspecto","Effekte und Aussehen","Effets et apparence","Efeitos e visual","Efektler ve görünüm"],
"Screen shaking":["Skärmskakning","Temblor de pantalla","Bildschirmwackeln","Secousses de l'écran","Tremor da tela","Ekran sarsıntısı"],
"Reduce animations":["Färre animationer","Reducir animaciones","Animationen reduzieren","Réduire les animations","Reduzir animações","Animasyonları azalt"],
"Neon theme":["Neontema","Tema neón","Neon-Thema","Thème néon","Tema neon","Neon tema"],
"Purple":["Lila","Morado","Lila","Violet","Roxo","Mor"],"Cyan":["Cyan","Cian","Cyan","Cyan","Ciano","Camgöbeği"],"Pink":["Rosa","Rosa","Pink","Rose","Rosa","Pembe"],
"Auto Spin speed":["Autosnurr-hastighet","Velocidad del giro automático","Auto-Dreh-Tempo","Vitesse du tour auto","Velocidade do giro automático","Otomatik çevirme hızı"],
"Turbo Auto Spin":["Turbo-autosnurr","Giro automático turbo","Turbo-Auto-Dreh","Tour auto turbo","Giro automático turbo","Turbo otomatik çevirme"],
"Online":["Online","En línea","Online","En ligne","Online","Çevrimiçi"],
"Global announcement sounds":["Ljud för globala meddelanden","Sonidos de anuncios globales","Töne für globale Meldungen","Sons des annonces globales","Sons dos anúncios globais","Küresel duyuru sesleri"],
"Language":["Språk","Idioma","Sprache","Langue","Idioma","Dil"],
"Item Collection":["Föremålssamling","Colección de objetos","Item-Sammlung","Collection d'objets","Coleção de itens","Eşya Koleksiyonu"],
"Collection rewards":["Samlingsbelöningar","Premios de colección","Sammlungsbelohnungen","Récompenses de collection","Recompensas da coleção","Koleksiyon ödülleri"],
"Richest":["Rikast","Más ricos","Am reichsten","Les plus riches","Mais ricos","En zenginler"],
"Most spins":["Flest snurr","Más giros","Meiste Drehs","Le plus de tours","Mais giros","En çok çevirme"],
"Rarest item":["Sällsyntaste föremål","Objeto más raro","Seltenstes Item","Objet le plus rare","Item mais raro","En nadir eşya"],
"Most rebirths":["Flest återfödelser","Más renacimientos","Meiste Wiedergeburten","Le plus de renaissances","Mais renascimentos","En çok yeniden doğuş"],
"Most trades":["Flest byten","Más intercambios","Meiste Trades","Le plus d'échanges","Mais trocas","En çok takas"],
"Total earned":["Totalt tjänat","Total ganado","Insgesamt verdient","Total gagné","Total ganho","Toplam kazanç"],
"Highest level":["Högsta nivå","Nivel más alto","Höchstes Level","Niveau le plus haut","Nível mais alto","En yüksek seviye"],
"Player":["Spelare","Jugador","Spieler","Joueur","Jogador","Oyuncu"],
"Soda Shop":["Läskbutik","Tienda de refrescos","Limo-Laden","Boutique de sodas","Loja de refrigerantes","Gazoz Dükkanı"],
"Add a friend":["Lägg till en vän","Añadir un amigo","Freund hinzufügen","Ajouter un ami","Adicionar amigo","Arkadaş ekle"],
"Friend requests":["Vänförfrågningar","Solicitudes de amistad","Freundschaftsanfragen","Demandes d'ami","Pedidos de amizade","Arkadaşlık istekleri"],
"Your friends":["Dina vänner","Tus amigos","Deine Freunde","Tes amis","Seus amigos","Arkadaşların"],
"Christmas Event":["Julevent","Evento de Navidad","Weihnachts-Event","Événement de Noël","Evento de Natal","Noel Etkinliği"],
"December items":["Decemberföremål","Objetos de diciembre","Dezember-Items","Objets de décembre","Itens de dezembro","Aralık eşyaları"],
"Opens soon":["Öppnar snart","Abre pronto","Öffnet bald","Ouvre bientôt","Abre em breve","Yakında açılıyor"],
"Event over":["Eventet är slut","Evento terminado","Event vorbei","Événement terminé","Evento encerrado","Etkinlik bitti"],
"Displayed title":["Visad titel","Título mostrado","Angezeigter Titel","Titre affiché","Título exibido","Gösterilen unvan"],
"Banner":["Banderoll","Banner","Banner","Bannière","Banner","Afiş"],
"Continue":["Fortsätt","Continuar","Weiter","Continuer","Continuar","Devam"],
"Close":["Stäng","Cerrar","Schließen","Fermer","Fechar","Kapat"],
"Nice":["Snyggt","Genial","Super","Super","Boa","Harika"],
"Show me":["Visa mig","Muéstrame","Zeig's mir","Montre-moi","Me mostra","Göster"],
"Coming soon":["Kommer snart","Próximamente","Bald verfügbar","Bientôt","Em breve","Yakında"],
"Rebirths":["Återfödelser","Renacimientos","Wiedergeburten","Renaissances","Renascimentos","Yeniden doğuşlar"],
"Only unlocked":["Endast upplåsta","Solo desbloqueadas","Nur freigeschaltete","Seulement débloquées","Só desbloqueadas","Sadece açılanlar"],
"Menus and buttons are translated. Item and rarity names stay the same for everyone":["Menyer och knappar är översatta. Namn på föremål och sällsyntheter är samma för alla","Los menús y botones están traducidos. Los nombres de objetos y rarezas son iguales para todos","Menüs und Buttons sind übersetzt. Item- und Seltenheitsnamen bleiben für alle gleich","Les menus et boutons sont traduits. Les noms d'objets et de raretés restent les mêmes pour tous","Menus e botões estão traduzidos. Nomes de itens e raridades são iguais para todos","Menüler ve düğmeler çevrildi. Eşya ve nadirlik adları herkes için aynı kalır"],
};
const LANG_RE=/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su;
let langIdx=-1, langObs=null;
function trText(n){ const v=n.nodeValue; if(!v||v.length>140) return; const m=LANG_RE.exec(v); if(!m||!m[2]) return; const t=I18N[m[2]]; if(t) n.nodeValue=m[1]+t[langIdx]+m[3]; }
function trTree(root){ if(langIdx<0||!root) return;
  if(root.nodeType===3){ trText(root); return; }
  if(root.nodeType!==1 || root.closest&&root.closest("script,style,textarea,#chatLog,.toasts")) return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); let n; while(n=w.nextNode()) trText(n);
  root.querySelectorAll&&root.querySelectorAll("input[placeholder]").forEach(i=>{ const t=I18N[i.placeholder]; if(t) i.placeholder=t[langIdx]; }); }
function applyLang(){
  const l=(U13&&S&&S.settings.lang)||"en"; langIdx=LANGS.indexOf(l); document.documentElement.lang=l;
  if(langIdx<0||langObs) { if(langIdx>=0) trTree(document.body); return; }
  trTree(document.body);
  langObs=new MutationObserver(ms=>{ for(const m of ms){ if(m.type==="characterData") trText(m.target); else m.addedNodes.forEach(trTree); } });
  langObs.observe(document.body,{childList:true,subtree:true,characterData:true});
}
$("sLang").addEventListener("change",e=>{ S.settings.lang=e.target.value; save(); cloudSave(true); setTimeout(()=>location.reload(),300); });   // reload so every text switches cleanly

/* ================= Update 13: quests, mutations, titles, collection rewards, Christmas ================= */
function questReady(){ if(!U13||!S||!lvOpen("daily")) return false; const q=G.questsFor(S,new Date()); return q.list.some(x=>!x.claimed&&G.questDone(x)); }
let questDoneSeen=-1;
function u13Tick(){
  if(!S||!U13) return;
  G.checkTitles(S).forEach(n=>{ toast(`<b>🏅 New title: ${esc(n)}</b><br>Pick it in Profile.`); sfx("win",4); });
  G.checkCollTiers(S).forEach(t=>{ toast(`<b>📖 ${TIERS[t].n} collection complete!</b><br>+2% luck, a new profile picture and a new banner.`,t); sfx("win",6); confetti(160,[TIERS[t].c,"#fff","#ffe9a8"]); });
  const q=G.questsFor(S,new Date()), n=q.list.filter(x=>!x.claimed&&G.questDone(x)).length;
  if(questDoneSeen>=0 && n>questDoneSeen && lvOpen("daily")) toast(`<b>🎯 Quest done!</b> Claim it in Daily Rewards.`);
  questDoneSeen=n; renderNav();
}
let u13T=0; function u13Soon(){ clearTimeout(u13T); u13T=setTimeout(u13Tick,300); }
function renderQuests(){
  const box=$("questBox"); if(!box) return; box.hidden=!U13; if(!U13) return;
  const q=G.questsFor(S,new Date());
  $("qList").innerHTML=q.list.map((x,i)=>{ const done=G.questDone(x), rw=G.QUEST_REWARD[i], pct=x.k==="tier"?(done?100:0):Math.min(100,x.p/x.n*100);
    const prog=x.k==="tier"?(done?"Done!":"Not yet"):x.k==="sell"?"$"+G.fmtShort(x.p)+" / $"+G.fmtShort(x.n):x.p+" / "+x.n;
    return `<div class="quest ${x.claimed?"claimed":done?"ready":""}"><div class="qTop"><b>${esc(G.questText(x))}</b><span class="muted">${prog}</span></div>
      <div class="qBar"><i style="width:${pct}%"></i></div>
      <div class="qBot"><span class="muted">Reward: +${rw.xp} XP, +${rw.free} free spins</span>${x.claimed?'<span class="qOk">✓ Claimed</span>':`<button class="btn sm ${done?"green":""}" data-q="${i}" ${done?"":"disabled"}>Claim</button>`}</div></div>`; }).join("");
  const all=q.list.every(x=>x.claimed);
  $("qBonus").innerHTML=all?"🎉 All 3 done today! You got 2x luck for 10 minutes.":"Finish all 3 for a bonus: <b>2x luck for 10 minutes</b>.";
  const m=new Date(); m.setHours(24,0,0,0); $("qReset").textContent="New quests in "+cdText(m-Date.now());
}
document.addEventListener("click",e=>{ const b=e.target.closest("#qList [data-q]"); if(!b||!S) return;
  const r=G.claimQuest(S,+b.dataset.q,Date.now()); if(!r) return;
  gainXp(r.xp); sfx("win",4); confetti(90,["#2bd96b","#fff","#ffc53d"]); coinBurst(b);
  toast(`<b>Quest claimed!</b> +${r.xp} XP, +${r.free} free spins`+(r.bonus?"<br><b>🎉 All 3 done: 2x luck for 10 minutes!</b>":""));
  save(); renderTop(); renderDaily(); renderNav(); });
setInterval(()=>{ if(view==="daily"&&S&&U13&&$("qReset")){ const m=new Date(); m.setHours(24,0,0,0); $("qReset").textContent="New quests in "+cdText(m-Date.now()); } },1000);

function mutCard(it,e,q,val,mi){ const M=G.MUTATIONS[mi];
  return `<div class="icard t${it.t} mutCard fx-${M.fx}" style="--mc:${M.c}">
    <span class="qty">x${q}</span><span class="mutTag">✨ ${esc(M.n)} x${M.m}</span>
    <button class="ic" data-info="${it.id}" aria-label="Item details"><span class="mutArt">${art(it)}</span></button>
    <div class="nm">${esc(M.n)} ${esc(it.name)}</div>
    <div class="row"><span class="tname">${TIERS[it.t].n}</span><b>${fmt(val)}</b></div>
    <div class="acts"><button class="btn sm" data-msell="${it.id}:${mi}" ${e.lock?"disabled":""}>Sell 1</button></div></div>`; }
function showMut(it,mi){ const M=G.MUTATIONS[mi];
  const tag=document.createElement("div"); tag.className="mutPop fx-"+M.fx; tag.style.setProperty("--mc",M.c); tag.textContent="✨ "+M.n.toUpperCase()+" x"+M.m+"!"; $("slot").prepend(tag);
  if(!fastAuto()) { sfx("win",Math.min(8,3+Math.floor(Math.log2(M.m)))); }
  toast(`<b>✨ Mutation: ${esc(M.n)}!</b> ${esc(it.name)} is worth <b>x${M.m}</b> (${fmt(Math.round(it.price*M.m))})`,Math.min(27,it.t+2));
  if(M.m>=10){ confetti(160,[M.c,"#fff","#ff00ff"]); shake(); }
}

/* ---------- Christmas event ---------- */
function xmasPhase(){ const n=net.serverNowSync(); return n<G.XMAS_FROM?"soon":n<G.XMAS_TO?"live":"over"; }
function dhms(ms){ const s=Math.max(0,Math.floor(ms/1000)), d=Math.floor(s/86400); return (d?d+"d ":"")+cdText(s%86400*1000); }
let xmasLastRes=null;
function renderXmas(){
  if(!U13){ go("spin"); return; }
  const ph=xmasPhase(), n=net.serverNowSync();
  if(ph==="live" && !S.xmasSeen){ S.xmasSeen=true; save(); renderNav(); }
  $("xmTime").innerHTML= ph==="soon" ? `Opens in <b class="xmCd">${dhms(G.XMAS_FROM-n)}</b>` : ph==="live" ? `Ends in <b class="xmCd">${dhms(G.XMAS_TO-n)}</b>` : `The Christmas event is over. See you next year! 🎄`;
  $("xmSpin").disabled = ph!=="live";
  $("xmSpin").textContent = ph==="soon" ? "🔒 Opens soon" : ph==="live" ? "SPIN (FREE) 🎁" : "Event over";
  const got=G.XMAS_ITEMS.filter(i=>S.found[i.id]).length; $("xmN").textContent=got+" / "+G.XMAS_ITEMS.length;
  $("xmItems").innerHTML=G.XMAS_ITEMS.map(it=>{ const k=S.found[it.id]||0; return `<button class="citem t${it.t} ${k?"":"unk"}" data-info="${it.id}">${art(it,!k)}<div class="n">${k?esc(it.name):"???"}</div><div class="muted">${TIERS[it.t].n}</div></button>`; }).join("");
  if(!xmasLastRes) $("xmSlot").innerHTML=`<div class="xmIdle">🎁</div><div class="muted">Free spins, Common to <b class="t22"><span class="tname">Ibski</span></b>.<br>Almost half of the drops are December-only items!</div>`;
}
$("xmItems").addEventListener("click",e=>{ const b=e.target.closest("[data-info]"); if(b) itemInfo(+b.dataset.info); });
$("xmSpin").addEventListener("click",()=>{
  if(!S||xmasPhase()!=="live") return;
  const r=G.xmasSpin(S,net.serverNowSync()); if(!r.ok) return;
  const it=r.item, b=$("xmSpin"); b.disabled=true; setTimeout(()=>{ if(view==="xmas") b.disabled=xmasPhase()!=="live"; },G.XMAS_GAP);
  xmasLastRes=r; sfx("win",it.t);
  $("xmSlot").innerHTML=`<div class="xmRes t${it.t}">${art(it)}<div class="tierTag" style="--tc:${TIERS[it.t].c}">${TIERS[it.t].n.toUpperCase()}!</div><b>${esc(it.name)}</b><div class="muted">${oneIn((()=>{ const xs=G.XMAS_ITEMS.filter(x=>x.t===it.t).length; return it.xmas ? r.dist[it.t]*0.45/xs : r.dist[it.t]*(xs?0.55:1)*it.w; })())} · ${fmt(it.price)}${it.xmas?" · 🎄 December item":""}</div></div>`;
  if(r.mut!=null){ const M=G.MUTATIONS[r.mut]; const tag=document.createElement("div"); tag.className="mutPop fx-"+M.fx; tag.style.setProperty("--mc",M.c); tag.textContent="✨ "+M.n.toUpperCase()+" x"+M.m+"!"; $("xmSlot").prepend(tag); toast(`<b>✨ Mutation: ${esc(M.n)}!</b> ${esc(it.name)} is worth <b>x${M.m}</b>`); }
  gainXp(1+(S.found[it.id]===1?10:0));
  if(it.t>=4){ confetti(it.t>=8?220:110,[TIERS[it.t].c,"#fff","#ff3b3b","#2bd96b"]); toast(`<b>🎄 ${TIERS[it.t].n}!</b> ${esc(it.name)}`,it.t); }
  if(it.t>=8) shake();
  G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); G.checkCollection(S);
  save(); renderTop(); renderXmas(); maybeAnnounce(it,r.dist);
});
setInterval(()=>{ if(view==="xmas"&&S&&U13){ const ph=xmasPhase(), n=net.serverNowSync(); const el=$("xmTime"); if(el&&ph!=="over") el.querySelector(".xmCd")&&(el.querySelector(".xmCd").textContent=dhms((ph==="soon"?G.XMAS_FROM:G.XMAS_TO)-n)); if(ph==="live"&&$("xmSpin").textContent.startsWith("🔒")) renderXmas(); } },1000);

function renderDaily(){ renderQuests();
  const st=G.dailyState(S,new Date(net.serverNowSync()));
  $("dTxt").textContent=`Streak: ${S.daily.streak} day${S.daily.streak===1?"":"s"}. `+(st.canClaim?"Today's reward is ready!":"Come back tomorrow for Day "+(st.day+1)+".");
  $("days").innerHTML=DAILY.map((d,i)=>`<div class="day ${i<st.day?"done":""} ${i===st.day&&st.canClaim?"now":""}"><b>Day ${i+1}</b><span>${esc(d.txt)}</span>${i<st.day?'<span class="muted">Claimed</span>':""}</div>`).join("");
  $("dClaim").disabled=!st.canClaim;
}
$("dClaim").addEventListener("click",async()=>{
  $("dClaim").disabled=true; let t;
  try{ t=await net.serverNow(); }catch(e){ toast("Couldn't reach the server clock. Try again."); renderDaily(); return; }
  const r=G.claimDaily(S,new Date(t)); if(!r.ok){ renderDaily(); return; }
  gainXp(50);
  sfx("win",4); confetti(120,["#2bd96b","#fff","#ffc53d"]); toast("<b>Day "+(r.day+1)+" claimed!</b> "+esc(DAILY[r.day].txt));
  G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); G.checkCollection(S);
  save(); renderTop(); renderNav(); renderDaily();
});

/* ---------- ACHIEVEMENTS ---------- */
function renderAch(){
  const n=ACH.filter(a=>S.ach[a[0]]).length; $("achN").textContent=n+" / "+ACH.length;
  $("alist").innerHTML=ACH.map(([id,name,desc,,rw])=>{const d=S.ach[id]; return `<div class="ach ${d?"done":""}"><div class="badge">${d?"✓":"?"}</div><div><b>${esc(name)}</b><small>${esc(desc)}</small><small>Reward: ${rwText(rw)}</small></div></div>`}).join("");
}

/* ---------- PROFILE ---------- */
// Banners (not custom). need = rarity you must have found to use it
const BANNERS=[
  {n:"None",css:""},
  {n:"Neon Night",css:"linear-gradient(135deg,#2b0b52,#ff4fd8)"},
  {n:"Ocean",css:"linear-gradient(135deg,#032b4a,#00c6ff)"},
  {n:"Forest",css:"linear-gradient(135deg,#0b3d1e,#3fdc7c)"},
  {n:"Sunset",css:"linear-gradient(135deg,#ff5f6d,#ffc371)"},
  {n:"Candy",css:"repeating-linear-gradient(45deg,#ff7ad1 0 18px,#ffc7ee 18px 36px)"},
  {n:"Galaxy",css:"radial-gradient(#fff 1px,transparent 1.6px) 0 0/26px 26px,radial-gradient(#fff9 1px,transparent 1.4px) 13px 13px/26px 26px,linear-gradient(135deg,#0b0033,#4a1a7a)"},
  {n:"Lava",css:"radial-gradient(circle at 30% 130%,#ff3d00,#5a0b00 60%,#1a0400)"},
  {n:"Matrix",css:"repeating-linear-gradient(90deg,#001a06 0 10px,#00380f 10px 12px)"},
  {n:"Gold",css:"linear-gradient(135deg,#6b4e00,#ffd54a 50%,#6b4e00)",need:6},
  {n:"Holy",css:"radial-gradient(circle,#fffdf2,#ffe9a6 60%,#c9a227)",need:11},
  {n:"ABTINIUM",css:"radial-gradient(circle at 70% 50%,#00ffa3,#003a26 60%,#001a10)",need:16},
  {n:"Ibski Mountain",css:"linear-gradient(160deg,transparent 55%,#fff 55.5%,#dff4ff 70%),linear-gradient(200deg,transparent 50%,#eaf8ff 50.5%),linear-gradient(180deg,#bfe9ff,#3a6ea5)",need:22},
  {n:"MIESKOOOOO!!!!",css:"linear-gradient(90deg,#ff00ff,#00e5ff,#ffe600,#ff0080,#ff00ff)",need:27},
];
TIERS.forEach((t,ti)=>BANNERS.push({n:t.n+" Collector",css:`linear-gradient(120deg,#0d0620 0%,#0d0620 30%,${t.c} 30%,${t.c} 34%,#0d0620 34%,#0d0620 42%,${t.c} 100%)`,coll:ti}));   // Update 13: one per rarity
const bnCss=i=>(BANNERS[i]&&BANNERS[i].css)||"";
function renderProfile(){
  const myId=net.myUid(), mp=picOf(myId)||{};
  $("pBanner").style.background=safeImg(mp.banner)?`center/cover url(${mp.banner})`:bnCss(S.banner||0); $("pBanner").classList.toggle("has",safeImg(mp.banner)||!!bnCss(S.banner||0));
  $("pAv").innerHTML=pfpHTML(myId,S.avatar,120); $("picTools").hidden=!G.FEATURES.u11||SAFE; $("pNick").textContent=S.nick; $("pTitle").textContent=S.title;
  $("pTitleSel").innerHTML=S.titles.map(t=>`<option ${t===S.title?"selected":""}>${esc(t)}</option>`).join("");
  $("pAvs").innerHTML=Array.from({length:AV_COUNT+(U13?TIERS.length:0)},(_,i)=>{ const ct=avColl(i); const lock=ct>=0 ? !(S.collTiers||[]).includes(ct) : avNeed(i)>0 && S.stats.best<avNeed(i);
    return `<button data-av="${i}" aria-pressed="${S.avatar===i}" aria-label="Avatar ${i+1}" class="${lock?"locked":""}" title="${lock?(ct>=0?"Find every "+TIERS[ct].n+" item (Collection) to unlock":"Find a "+TIERS[avNeed(i)].n+" item to unlock"):""}">${avatar(i,44)}</button>`; }).join("");
  $("pBns").innerHTML=BANNERS.map((b,i)=>{ if(b.coll!=null&&!U13) return ""; const lock=b.coll!=null ? !(S.collTiers||[]).includes(b.coll) : (b.need||0)>0 && S.stats.best<b.need;
    return `<button data-bn="${i}" aria-pressed="${(S.banner||0)===i}" class="${lock?"locked":""}" style="background:${b.css||"var(--panel2)"}" title="${lock?(b.coll!=null?"Find every "+TIERS[b.coll].n+" item (Collection) to unlock":"Find a "+TIERS[b.need].n+" item to unlock"):b.n}">${esc(b.n)}</button>`; }).join("");
  const best=S.stats.bestId>=0?ITEMS[S.stats.bestId]:null;
  const kv=[["Money",fmt(S.money)],["Total earned",fmt(S.stats.earned)],["Total spins",S.stats.spins.toLocaleString("en-US")],["Items sold",S.stats.sold.toLocaleString("en-US")],
    ["Rarest item",best?`<span class="tname t${best.t}">${esc(best.name)}</span>`:"None"],["Rebirths",S.rebirths],["Achievements",ACH.filter(a=>S.ach[a[0]]).length+" / "+ACH.length],
    ["Collection",(G.collectionPct(S)*100).toFixed(1)+"%"],["Machines unlocked",S.unlocked.length+" / "+MACHINES.filter(M=>G.machineOpen(M.i)).length],["Account created",new Date(S.created).toLocaleDateString()]];
  $("pStats").innerHTML=kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join("");
}
$("pTitleSel").addEventListener("change",e=>{ S.title=e.target.value; save(); renderTop(); renderProfile(); });
$("pAvs").addEventListener("click",e=>{ const b=e.target.closest("[data-av]"); if(!b) return; if(b.classList.contains("locked")){ toast(b.title); return; } S.avatar=+b.dataset.av; save(); renderTop(); renderProfile(); publishNow(); });
$("pBns").addEventListener("click",e=>{ const b=e.target.closest("[data-bn]"); if(!b) return; if(b.classList.contains("locked")){ toast(b.title); return; } S.banner=+b.dataset.bn; save(); renderProfile(); publishNow(); });

/* ---------- SODA SHOP ---------- */
function sodaArt(id,size){ const d=G.SODAS.find(x=>x.id===id), c=d.c, z=size||70, rb=id==="mies";
  return `<svg viewBox="0 0 64 64" width="${z}" height="${z}" aria-hidden="true">${rb?`<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff00ff"/><stop offset=".5" stop-color="#00e5ff"/><stop offset="1" stop-color="#ffe600"/></linearGradient></defs>`:""}
    <rect x="26" y="4" width="12" height="7" rx="2" fill="#ddd"/><path d="M25 11h14v7l6 9v29a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4V27l6-9z" fill="${rb?"url(#sg)":c}" opacity=".95"/>
    <rect x="19" y="32" width="26" height="14" fill="#fff" opacity=".85"/><path d="M27 39l3 3 7-7" stroke="${rb?"#ff00ff":c}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M23 22h5v32h-5z" fill="#fff" opacity=".25"/><circle cx="35" cy="52" r="1.6" fill="#fff" opacity=".7"/><circle cx="39" cy="48" r="1.2" fill="#fff" opacity=".7"/></svg>`; }
const shopWin=()=>G.shopWindow(net.serverNowSync());
function renderShop(){
  const now=Date.now(), win=shopWin(), stock=G.shopStock(win), left=(win+1)*G.SHOP_EVERY-net.serverNowSync();
  const mm=Math.floor(left/60000), ss=Math.floor(left%60000/1000);
  const cards=stock.map(x=>{ const d=G.SODAS.find(y=>y.id===x.id), got=G.shopBought(S,win,x.id), rest=x.q-got, price=G.sodaPrice(S,x.id);
    return `<div class="soda ${rest<=0?"out":""} ${d.id==="mies"?"mies":""}" style="--sc:${d.c}"><span class="left">${rest<=0?"SOLD OUT":rest+" left"}</span>${sodaArt(d.id,80)}<h3>${esc(d.n)}</h3><div class="muted">${d.d}</div>
      <button class="btn ${S.money>=price&&rest>0?"acc":""}" data-buysoda="${d.id}" ${S.money<price||rest<=0?"disabled":""} style="width:100%">Buy · ${fmt(price)}</button></div>`; }).join("");
  const inv=G.SODAS.filter(d=>S.sodaInv&&S.sodaInv[d.id]>0).map(d=>`<div class="chip">${sodaArt(d.id,32)}<b>${esc(d.n)}</b> x${S.sodaInv[d.id]}<button class="btn sm green" data-drink="${d.id}">Drink</button></div>`).join("");
  const act=G.SODAS.filter(d=>S.sodas&&S.sodas[d.id]>now).map(d=>{ const t=Math.ceil((S.sodas[d.id]-now)/1000); return `<div class="chip">${sodaArt(d.id,28)}<b>${esc(d.n)}</b> ${d.mult}x · ${Math.floor(t/60)}:${String(t%60).padStart(2,"0")}</div>`; }).join("");
  $("shopBody").innerHTML=`<div class="shopTop"><p class="muted" style="margin:0;max-width:640px">Sodas give you extra luck for a while. The shop restocks every 5 minutes, and <b>everyone</b> sees the same stock. Rare sodas are rare in the shop too. Watch out for the MIESKOOOOO!!!! Soda! Only your strongest soda counts, and drinking the same soda again adds more time.</p>
    <div class="shopTimer">Restock in ${mm}:${String(ss).padStart(2,"0")}</div></div>
    <div class="sodaGrid">${cards}</div>
    <h2 style="margin:24px 0 4px">Your sodas</h2>${inv?`<div class="myS">${inv}</div>`:`<p class="muted">You don't have any sodas. Buy some above!</p>`}
    ${act?`<h2 style="margin:20px 0 4px">Active now</h2><div class="myS">${act}</div>`:""}`;
}
$("shopBody").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(b.dataset.buysoda){ const r=G.buySoda(S,b.dataset.buysoda,shopWin());
    if(!r.ok){ toast(r.reason==="money"?"Not enough money.":r.reason==="sold out"?"Sold out! Wait for the next restock.":"That soda isn't in stock anymore."); renderShop(); return; }
    sfx("win",3); toast("<b>Bought!</b> Drink it under \"Your sodas\"."); save(); renderTop(); renderShop(); }
  if(b.dataset.drink){ const r=G.drinkSoda(S,b.dataset.drink,Date.now()); if(r.ok){ gainXp(5); sfx("win",5); confetti(80,[G.SODAS.find(d=>d.id===b.dataset.drink).c,"#fff"]); toast("<b>Glug glug!</b> Your luck is boosted. 🥤"); save(); renderTop(); renderShop(); } }
});
// tick: update the timer, and tell everyone when something rare is in stock
let lastShopWin=null;
setInterval(()=>{ if(!S||!net) return; const w=shopWin();
  if(lastShopWin!==null && w!==lastShopWin){ const st=G.shopStock(w), best=st.map(x=>G.SODAS.findIndex(d=>d.id===x.id)).sort((a,b)=>b-a)[0];
    if(best>=4){ const d=G.SODAS[best]; toast(`<b>🛒 Shop restocked!</b> ${d.id==="mies"?"⚠️ The <b>MIESKOOOOO!!!! Soda</b> is in stock!!!":esc(d.n)+" is in stock!"}`,d.id==="mies"?16:8); } }
  lastShopWin=w; if(view==="shop") renderShop(); else if(view==="spin") renderTop(); },1000);

/* ---------- SETTINGS ---------- */
const NICK_RE=/^[A-Za-z0-9_]{3,16}$/;
function applySettings(){
  document.documentElement.dataset.acc=S.settings.theme;
  document.body.classList.toggle("reduce",S.settings.reduce);
}
const ROMAN=["","I","II","III","IV","V","VI","VII","VIII","IX","X"];
function turboInfo(lv){ return lv===0?"no Turbo":"Turbo "+ROMAN[lv]+" · "+(lv>=2?300:200)+"% speed"+(lv>=3?" · "+lv+" spins at once":""); }
function renderSpeed(){ $("sSpeed").max=G.maxSpeed(S);
  const lv=G.turboLv(S); $("turbo2Row").hidden=true; $("turboRow").hidden=!G.FEATURES.u11;
  $("turboTxt").textContent=lv?"You have "+turboInfo(lv):"Buy Turbo to spin faster. 3 levels: Turbo I to Turbo III.";
  $("turboOn").style.display=lv<G.TURBO_MAX?"none":""; $("turboBuy").hidden=lv>=G.TURBO_MAX;
  if(lv<G.TURBO_MAX){ const c=G.TURBO_COSTS[lv]; $("turboBuy").textContent="Buy Turbo "+ROMAN[lv+1]+" · "+fmt(c); $("turboBuy").disabled=S.money<c; $("turboBuy").title=turboInfo(lv+1); }
  const v=Math.min(S.settings.autoSpeed??50,G.maxSpeed(S)); $("sSpeed").value=v; $("sSpeedVal").textContent=v+"%"; $("sPopRow").hidden=v<70; $("sPop").checked=!!S.settings.rarityPop; $("sAnti").checked=!!S.settings.antiStop; $("sAntiLv").checked=!!S.settings.antiLevel; }
$("turboBuy").addEventListener("click",()=>{ const r=G.buyTurbo(S); if(r.ok){ sfx("win",Math.min(11,5+r.level)); toast("<b>⚡ Turbo "+ROMAN[r.level]+" unlocked!</b> "+turboInfo(r.level)); if(r.level>=2&&(S.settings.autoSpeed??50)<G.maxSpeed(S)) S.settings.autoSpeed=G.maxSpeed(S); save(); cloudSave(true); renderTop(); renderSpeed(); } else toast(r.reason==="max"?"You already have Turbo III, the max!":"Not enough money."); });
$("sAnti").addEventListener("change",e=>{
  if(!e.target.checked){ S.settings.antiStop=false; save(); toast("Anti-Stop is off. Auto Spin will stop and show big popups again."); return; }
  e.target.checked=false;
  openModal(`<h2 style="color:#ffc53d">⚠️ WARNING</h2><p>If you turn this on, you <b>won't see Legendary or better easily</b>.</p>
    <p class="muted">Auto Spin will never stop and the big popups won't show. You'll only see a small "You got LEGENDARY!" message and a notification.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn green" id="antiOn" style="flex:1">TURN ON</button><button class="btn red" data-close style="flex:1">KEEP OFF</button></div>`);
});
// Anti-Level-Stop: no big LEVEL UP screen, just a small message (asks first, like Anti-Stop)
$("sAntiLv").addEventListener("change",e=>{
  if(!e.target.checked){ S.settings.antiLevel=false; save(); toast("Anti-Level-Stop is off. You'll see the big LEVEL UP screen again."); return; }
  e.target.checked=false;
  openModal(`<h2 style="color:#ffc53d">⚠️ WARNING</h2><p>If you turn this on, you <b>won't see the LEVEL UP screen</b> or the short explanations when new tabs unlock.</p>
    <p class="muted">You'll only see a small "You leveled up!" message, and new tabs will glow in the menu.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn green" id="antiLvOn" style="flex:1">TURN ON</button><button class="btn red" data-close style="flex:1">KEEP OFF</button></div>`);
});
document.addEventListener("click",e=>{ if(e.target.id!=="antiLvOn") return; S.settings.antiLevel=true; save(); $("sAntiLv").checked=true; closeModal(); toast("<b>Anti-Level-Stop is ON.</b> Level ups only show a small message."); });
document.addEventListener("click",e=>{ if(e.target.id!=="antiOn") return; S.settings.antiStop=true; save(); $("sAnti").checked=true; closeModal(); toast("<b>Anti-Stop is ON.</b> Auto Spin won't stop for rare items."); });
$("sSpeed").addEventListener("input",e=>{ const was=(S.settings.autoSpeed??50)>=70; S.settings.autoSpeed=+e.target.value; save(); renderSpeed(); if(!was && S.settings.autoSpeed>=70) toast("<b>Unlocked:</b> rarity popup setting!"); });
$("sPop").addEventListener("change",e=>{ S.settings.rarityPop=e.target.checked; save(); });
function renderSettings(){
  renderSpeed(); renderAnnShow(); renderTracks();
  $("sNick").value=S.nick; $("sMusic").value=S.settings.music; $("sSfx").value=S.settings.sfx;
  $("sMute").checked=S.settings.mute||sdkMuted; $("sMute").disabled=sdkMuted; $("sMute").title=sdkMuted?"Sound is muted by CrazyGames":""; $("sShake").checked=S.settings.shake; $("sReduce").checked=S.settings.reduce; $("sTheme").value=S.settings.theme;
  renderAccount();
  try{ $("sCode").value=btoa(unescape(encodeURIComponent(JSON.stringify(S)))); }catch(e){ $("sCode").value=""; }
}
$("sNickBtn").addEventListener("click",async()=>{
  const v=$("sNick").value.trim();
  if(!NICK_RE.test(v)){ $("sNickMsg").textContent="Use 3 to 16 letters, numbers or _."; return; }
  if(badNick(v)){ $("sNickMsg").textContent="That nickname isn't allowed. Please pick a nice one."; return; }
  if(v===S.nick){ $("sNickMsg").textContent="That's already your nickname."; return; }
  $("sNickMsg").textContent="Checking…";
  const r=await net.claimNick(v,S.nick);
  if(r==="taken"){ $("sNickMsg").textContent="Sorry, "+v+" is already taken."; return; }
  if(r!=="ok"){ $("sNickMsg").textContent="Couldn't save. Check your connection."; return; }
  S.nick=v; save(); cloudSave(true); publishNow(); renderTop(); $("sNickMsg").textContent="Saved! You are now "+v+".";
});
$("sMusic").addEventListener("input",e=>{ S.settings.music=+e.target.value; save(); startMusic(); });
function renderTracks(){
  const cur=trackNow();
  $("sTracks").innerHTML=TRACKS.map((t,i)=>{ const locked=t.needs&&!G.FEATURES.newTiers; return `<button class="trk ${i===cur?"on2":""}" data-trk="${i}" ${locked?"disabled":""}><b>${i+1}</b> ${esc(t.n)}${locked?' <span class="muted">(12:00)</span>':""}</button>`; }).join("");
}
$("sTracks").addEventListener("click",e=>{ const b=e.target.closest("[data-trk]"); if(!b) return; S.settings.track=+b.dataset.trk; musicStep=0; save(); startMusic(); musicTick(); renderTracks(); });
$("sSfx").addEventListener("input",e=>{ S.settings.sfx=+e.target.value; save(); });
$("sSfx").addEventListener("change",()=>sfx("win",2));
$("sMute").addEventListener("change",e=>{ S.settings.mute=e.target.checked; save(); musicTick(); });
$("sShake").addEventListener("change",e=>{ S.settings.shake=e.target.checked; save(); if(e.target.checked) shake(); });
$("sReduce").addEventListener("change",e=>{ S.settings.reduce=e.target.checked; save(); applySettings(); });
$("sTheme").addEventListener("change",e=>{ S.settings.theme=e.target.value; save(); applySettings(); });
$("sCopy").addEventListener("click",async()=>{ try{ await navigator.clipboard.writeText($("sCode").value); $("sCopyMsg").textContent="Copied!"; }catch(e){ $("sCode").select(); $("sCopyMsg").textContent="Select the code and copy it."; } });
$("sLoad").addEventListener("click",()=>{
  try{ const s=JSON.parse(decodeURIComponent(escape(atob($("sImport").value.trim())))); if(!s||s.v!==1||!s.nick) throw 0;
    stopAuto(); s.nick=S.nick; s.id=S.id; s.created=S.created; s.escrow=null; S=fix(s); shownMoney=S.money; cloudSave(true); publishNow(); save(); applySettings(); renderTop(); renderNav(); renderSettings(); $("sMsg").textContent="Save loaded. Welcome back, "+S.nick+"!"; $("sImport").value="";
  }catch(e){ $("sMsg").textContent="That code doesn't look right. Check you copied all of it."; }
});
let resetArm=0;
$("sResetAll").addEventListener("click",()=>{
  if(S.escrow){ toast("Finish or cancel your trade first."); return; }
  sfx("bad");
  openModal(`<div class="bigWarn"><h2>⚠️⚠️ WARNING ⚠️⚠️</h2>
    <p style="text-align:center;font-size:18px;margin:0"><b>Are you REALLY sure you want to reset ALL your progress?</b></p>
    <div class="wbox">You will lose <b>EVERYTHING</b>: money, items, machines, levels, pets, sodas, rebirths, achievements and your collection.<br><b>This can NOT be undone!</b></div>
    <p class="muted" style="text-align:center;margin:0 0 12px">You keep your nickname and your settings. The tutorial starts again.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn green" data-close style="flex:1">NO, KEEP MY PROGRESS</button><button class="btn red" id="resetGo" style="flex:1" disabled>Wait 3…</button></div></div>`);
  let n=3; const t=setInterval(()=>{ n--; const b=$("resetGo"); if(!b){ clearInterval(t); return; }
    if(n>0) b.textContent="Wait "+n+"…"; else { clearInterval(t); b.disabled=false; b.textContent="YES, RESET EVERYTHING"; } },1000);
});
document.addEventListener("click",async e=>{ if(e.target.id!=="resetGo"||e.target.disabled) return;
  closeModal(); stopAuto();
  const keep={id:S.id, nick:S.nick, created:S.created, settings:S.settings};
  S=G.newState(keep.nick); S.id=keep.id; S.created=keep.created; S.settings={...S.settings,...keep.settings};
  shownMoney=0; lastLv=1; dirty=true; save(); cloudSave(true); publishNow();
  applySettings(); renderTop(); renderNav(); go("spin");
  toast("<b>🗑️ All progress was reset.</b> A fresh start!");
  S.tut2=true; setTimeout(()=>{ $("tutAsk").hidden=false; },700);   // the tutorial again
});


/* ---------- welcome ---------- */
function showWelcome(){ if(CG){ autoStart(); return; } renderRestore("wRestore"); $("welcome").hidden=false; $("wNick").value=""; $("wNick").focus(); }
// CrazyGames version: no "enter your nickname" screen. We use your CrazyGames username,
// or an automatic name like Player4821 if you aren't logged in on CrazyGames.
function cleanNick(n){ let x=String(n||"").replace(/[^A-Za-z0-9_]/g,"").slice(0,16); if(x.length<3||badNick(x)) return ""; return x; }
async function cgUsername(){ try{ if(CGSDK&&CGSDK.user){ const u=await within(CGSDK.user.getUser(),4000,null); if(u&&u.username) return u.username; } }catch(e){} return ""; }
// Started as a guest (Player1234) and then logged in on CrazyGames? Switch to the CrazyGames username.
// Names the player picked themselves are never changed.
let cgSyncing=false;
async function syncCgNick(user){
  if(!CG||!S||cgSyncing||!/^Player\d{4}$/.test(S.nick)) return;
  cgSyncing=true;
  try{
    const testNick=MOCK?new URLSearchParams(location.search).get("cgnick"):null;   // only for testing
    const base=cleanNick(testNick||(user&&user.username)||await cgUsername()); if(!base) return;
    const rnd=()=>String(1000+Math.floor(Math.random()*9000));
    for(const name of [base, base.slice(0,12)+rnd(), base.slice(0,12)+rnd()]){
      const r=await net.claimNick(name,S.nick);
      if(r==="ok"){ S.nick=name; save(); cloudSave(true); publishNow(); renderTop(); if(view==="settings") renderSettings();
        toast("<b>Hi "+esc(name)+"!</b> You now use your CrazyGames name."); return; }
      if(r!=="taken") return;
    }
  }catch(e){ console.warn("CrazyGames name not used",e); } finally{ cgSyncing=false; }
}
async function autoStart(){
  $("loading").hidden=false; $("loadMsg").textContent="Getting your name…";
  const rnd=()=>String(1000+Math.floor(Math.random()*9000));
  const testNick=MOCK?new URLSearchParams(location.search).get("nick"):null;   // only for testing (?mock&nick=Name)
  const base=cleanNick(testNick||await cgUsername());
  const tries=base ? [base, base.slice(0,12)+rnd(), base.slice(0,12)+rnd()] : ["Player"+rnd(),"Player"+rnd(),"Player"+rnd()];
  for(const name of tries){
    $("wNick").value=name; $("wMsg").textContent="";
    await startGame();
    if(S){ $("loading").hidden=true; return; }
    if(!/taken/i.test($("wMsg").textContent)) break;     // something else went wrong: let the player type a name
  }
  $("loading").hidden=true; renderRestore("wRestore"); $("welcome").hidden=false; $("wNick").focus();
}
let starting=false;
async function startGame(){
  const v=$("wNick").value.trim();
  if(!NICK_RE.test(v)){ $("wMsg").textContent="Nickname must be 3 to 16 letters, numbers or _."; $("wMsg").style.color="var(--bad)"; sfx("bad"); return; }
  if(badNick(v)){ $("wMsg").textContent="That nickname isn't allowed. Please pick a nice one."; $("wMsg").style.color="var(--bad)"; sfx("bad"); return; }
  if(starting) return; starting=true; $("wStart").disabled=true; $("wMsg").textContent="Checking name…";
  let r=await within(net.claimNick(v,null),10000,"error");
  if(r==="error"){ $("wMsg").textContent="Still trying…"; await new Promise(x=>setTimeout(x,1500)); r=await within(net.claimNick(v,null),12000,"error"); }
  starting=false; $("wStart").disabled=false;
  if(r==="full") setTimeout(()=>setSleeping(true),500);
  if(SAFE && (r==="full"||r==="error") && !isOwnerNick(v)){
    S=G.newState(v); S.id=net.myUid(); S.nickPending=true; shownMoney=0; save(); $("welcome").hidden=true; boot(); startMusic();
    return;
  }
  if(r==="full"){ $("wMsg").textContent="The game server is too busy right now. Please try again in a few minutes."; $("wMsg").style.color="var(--bad)"; return; }
  if(r==="taken"){ $("wMsg").textContent="⚠ "+v+" is already taken. Try another nickname."; $("wMsg").style.color="var(--bad)"; sfx("bad"); return; }
  if(r!=="ok"){ $("wMsg").textContent="Couldn't create the account right now. Wait a moment and press Start again."; $("wMsg").style.color="var(--bad)"; return; }
  S=G.newState(v); S.id=net.myUid(); shownMoney=0; save(); await within(cloudSave(true),8000); await within(publishNow(),8000); $("welcome").hidden=true; boot(); startMusic();
  toast("<b>Welcome, "+esc(v)+"!</b> Classic is free forever, and you have 10 free spins for better machines. Good luck!");
}
$("wStart").addEventListener("click",startGame);
$("wNick").addEventListener("keydown",e=>{ if(e.key==="Enter") startGame(); });
let nickT=0;
$("wNick").addEventListener("input",()=>{ const v=$("wNick").value.trim(); const m=$("wMsg"); m.style.color="";
  clearTimeout(nickT);
  if(!v){ m.textContent="3 to 16 letters, numbers or _"; return; }
  if(!NICK_RE.test(v)){ m.textContent="Only letters, numbers or _, 3 to 16 long."; return; }
  if(badNick(v)){ m.textContent="That nickname isn't allowed."; m.style.color="var(--bad)"; return; }
  m.textContent="Checking…";
  nickT=setTimeout(async()=>{ const o=await net.nickOwner(v).catch(()=>undefined); if($("wNick").value.trim()!==v) return;
    if(o===undefined){ m.textContent="Couldn't check right now."; }
    else if(o && o!==net.myUid()){ m.textContent="⚠ "+v+" is already taken."; m.style.color="var(--bad)"; }
    else { m.textContent="✓ "+v+" is available!"; m.style.color="var(--good)"; } },350);
});

// Everyone gets asked about the 2.0 tutorial once (new players and old players). Waits until popups are closed.
function askTutorial(){ S.tut2=true; save();
  const t=setInterval(()=>{ if($("modal").hidden && $("rulesOvl").hidden && $("welcome").hidden && tutI<0){ clearInterval(t); $("tutAsk").hidden=false; } },400); }
function boot(){
  if(S.justWiped){ delete S.justWiped; save(); setTimeout(()=>{
    openModal(`<h2>🆕 RNG Simulator 2.0!</h2><p>The game got a <b>huge update</b>: levels, a new tutorial, a goal bar, better spins and more!</p>
      <p>To make it fair, <b>everyone starts fresh</b>: all progress was reset one time. Your nickname is still yours. Good luck! 🍀</p>
      <button class="btn green" data-close style="width:100%">Let's go!</button>`);
  },600); }
  if(!S.tut2) askTutorial();
  if(G.fixLevels(S)) save();
  lastLv=G.xpLevel(S.xp).level;
  if(sleeping){ $("sleepBar").hidden=false; $("sleepBar").innerHTML=sleepMsg(); }
  if(SAFE && !S.settings.cgAnn){ S.settings.cgAnn=true; if(!isOwnerNick(S.nick)) S.settings.annShow=TIERS.map((_,t)=>t).slice(4).map(()=>false); save(); }
  const tr=G.turboRefund(S); if(tr>0){ save(); setTimeout(()=>toast("<b>⚡ Turbo IV to X were removed</b> (too laggy). Turbo III is the max now, and you got "+fmt(tr)+" back!"),1500); }
  applySettings(); applyLang(); startOnline(); checkRules(); cgGameplayStart(); setTimeout(()=>syncCgNick(),1500);
  const h=location.hash.slice(1); view=VIEWS.some(v=>v[0]===h)?h:"spin";
  renderTop(); go(view);
}
window.addEventListener("hashchange",()=>{ const h=location.hash.slice(1); if(S&&VIEWS.some(v=>v[0]===h)&&h!==view) go(h); });
/* ================= ONLINE: presence, announcements, trading, friends, leaderboards, profiles ================= */
let ME=null, onlineStarted=false, friendReqs=0, friendDocs=[], annSeen=null, annList=[], activeTrade=null, tradeUnsub=null, lastTrade=null, invitesSeen=new Set(), shownInvite=null;
const pubCache=new Map();
let ONLINE=null, ONLINE_LIST=[];   // live list from the Realtime Database (null = not available, use Firestore lastSeen)
const isOnline=p=>p && (ONLINE ? ONLINE.has(p.id) : (p.lastSeen && net.serverNowSync()-p.lastSeen<70000));
let lastPub=0, pubBusy=false;
function pubData(){
  return {nick:S.nick, nickLower:S.nick.toLowerCase(), avatar:S.avatar, banner:S.banner||0, title:S.title, created:S.created, money:Math.floor(S.money), spins:S.stats.spins,
    bestId:S.stats.bestId, bestTier:S.stats.best, bestScore:S.stats.bestId>=0?Math.round(G.baseOdds(S.stats.bestId)):0, rebirths:S.rebirths,
    collPct:Math.round(G.collectionPct(S)*1000)/10, trades:S.stats.trades||0, earned:Math.floor(S.stats.earned), achN:Object.keys(S.ach).length, tradeFrom:S.settings.tradeFrom,
    ...lbCopy()};
}
// 2.0 leaderboards use new field names (s2_money...), so profiles from before the fresh start don't show up anymore
function lbCopy(){ const o={money:Math.floor(S.money), spins:S.stats.spins, bestScore:S.stats.bestId>=0?Math.round(G.baseOdds(S.stats.bestId)):0, rebirths:S.rebirths,
  collPct:Math.round(G.collectionPct(S)*1000)/10, trades:S.stats.trades||0, earned:Math.floor(S.stats.earned), achN:Object.keys(S.ach).length, level:G.xpLevel(S.xp).level};
  const r={}; for(const k in o) r["s2_"+k]=o[k]; return r; }
let presencePing=null;
async function publishNow(){
  if(presencePing) presencePing();
  if(!S||pubBusy) return; pubBusy=true; lastPub=Date.now();
  const job=net.publish(pubData()).then(()=>{ if(sleeping && !new URLSearchParams(location.search).has("sleep")) setSleeping(false); },noteErr);
  await within(job,30000,null);
  pubBusy=false;
}
async function getPub(uid,fresh){
  const c=pubCache.get(uid);
  if(c && !fresh && Date.now()-c.t<25000) return c.p;
  const p=await net.getUser(uid).catch(()=>null); pubCache.set(uid,{p,t:Date.now()}); return p;
}
function pName(p){ return p?esc(p.nick||"Player")+ownerTag(p):"Unknown player"; }

function startOnline(){
  if(onlineStarted) return; onlineStarted=true;
  publishNow();
  // CrazyGames: a nickname that couldn't be saved (server full) is tried again every 2 minutes
  const retryNick=async()=>{ if(!S||!S.nickPending) return; const r=await within(net.claimNick(S.nick,null),10000,"error"); if(r==="full") setSleeping(true);
    if(r==="ok"){ S.nickPending=false; save(); }
    else if(r==="taken"){ S.nickPending=false; save(); toast("<b>Someone else already has the nickname "+esc(S.nick)+".</b> Please pick a new one in Settings."); } };
  if(SAFE){ setTimeout(retryNick,20000); setInterval(retryNick,120000); }
  // Leaderboard profile: every 3 minutes is enough (it used to be every 25 s and used up the free limit)
  setInterval(()=>{ if(Date.now()-lastPub>(SAFE?600000:ONLINE?180000:25000)) publishNow(); },5000);
  const showCount=n=>{ $("tbOnline").innerHTML=`<span class="on yes"></span>${n} online`; };
  const cnt=async()=>{ if(ONLINE) return; try{ showCount(await net.countOnline()); }catch(e){} };
  const presInfo=()=>({nick:S.nick, avatar:S.avatar||0, title:S.title||""});
  (net.startPresence?net.startPresence(presInfo):Promise.resolve(false)).then(ok=>{
    if(!ok){ cnt(); setInterval(cnt,30000); return; }
    presencePing=ok;
    net.watchOnline(list=>{
      if(!list){ ONLINE=null; return; }
      const now=net.serverNowSync();
      ONLINE_LIST=list.filter(p=>now-p.lastSeen<300000);
      ONLINE=new Set(ONLINE_LIST.map(p=>p.id));
      showCount(ONLINE.size);
    });
  });
  net.watchAnnouncements(onAnnouncements,{msgsOnly:SAFE});
  net.watchInvites(onInvites);
  net.watchFriends(onFriends);
  recoverTrade();
  net.watchCmds(onCmds);
  loadPics(net.myUid(),true).then(()=>renderTop());
  net.watchBan(b=>{ if(banActive(b)) showBlock("ban","🚫 Banned",banText(b),false); });
  onConfig(CFG); renderAdminBtn();
  setInterval(()=>{ if(view==="trade") loadOnlineList(); if(view==="friends") renderFriends(); },30000);
}

/* ---------- global announcements ---------- */
function annText(a){
  if(a.kind==="msg") return `📢 ${esc(a.nick)}${tagFor(a.nick)}: ${esc(a.text||"")}`;
  const it=ITEMS[a.itemId], tn=TIERS[a.tier]?TIERS[a.tier].n:"Rare";
  if(a.odds==="Crafted") return `⚒️ GLOBAL: ${esc(a.nick)}${tagFor(a.nick)} just crafted ${esc(it?it.name:"?")} (${tn})!<small>in the Crafter · worth ${fmt(+a.value||0)}</small>`;
  return `🌍 GLOBAL: ${esc(a.nick)}${tagFor(a.nick)} just rolled ${esc(it?it.name:"?")} (${tn}), ${esc(a.odds)}!<small>on ${esc(a.machine)} · worth ${fmt(+a.value||0)}</small>`;
}
function onAnnouncements(list){
  annList=list.filter(a=>a.kind==="msg"||(a.tier>=4&&a.tier<TIERS.length));
  if(annSeen===null){ annSeen=new Set(annList.map(a=>a.id)); }
  else for(const a of annList.slice().reverse()) if(!annSeen.has(a.id)){ annSeen.add(a.id); showAnn(a); }
  if(view==="leaderboards") renderFeed();
}
let annFx=0;
function showAnn(a){
  if(!S||!annVisible(a)) return;
  if(a.kind==="msg"){ const d=document.createElement("div"); d.className="ann amsg"; d.innerHTML=annText(a); $("anns").prepend(d); while($("anns").children.length>3) $("anns").lastChild.remove(); setTimeout(()=>d.remove(),10000); if(S.settings.annSound) [784,988,1175].forEach((f,i)=>tone(f,.3,"triangle",.12,i*.1)); return; }
  const t=Math.max(4,Math.min(16,a.tier|0)), d=document.createElement("div");
  d.className="ann t"+t; d.innerHTML=annText(a); $("anns").prepend(d);
  while($("anns").children.length>3) $("anns").lastChild.remove();
  setTimeout(()=>d.remove(), t>=8?11000:7000);
  const snd=S.settings.annSound;
  if(t===5&&snd){ tone(220,.4,"sawtooth",.15); tone(330,.5,"sawtooth",.12,.15); }
  if(t===6&&snd) tone(1320,.8,"sine",.12);
  if(t===7&&snd){ [523,659,784,1047].forEach((f,i)=>tone(f,.25,"triangle",.12,i*.08)); }
  if(t>=8 && Date.now()-annFx>8000){ annFx=Date.now(); if(snd) sfx("mystery"); if(t>=11) shake(); confetti(60,[TIERS[t].c,"#fff","#000"]); }
}
function renderFeed(){
  $("feed").innerHTML = annList.length ? annList.map(a=>`<div class="t${a.kind==="msg"?4:a.tier}">${annText(a)}<small>${a.at?new Date(a.at).toLocaleString():""}</small></div>`).join("") : '<span class="muted">No rare finds yet. Legendary and rarer items show up here for everyone.</span>';
}

/* ---------- profiles ---------- */
function isFriend(uid){ return friendDocs.some(f=>f.status==="accepted"&&f.members.includes(uid)); }
async function openProfile(uid){
  openModal('<p class="muted">Loading profile…</p>');
  const p=await getPub(uid,true);
  if(!p){ openModal('<p>Player not found.</p><button class="btn" data-close>Close</button>'); return; }
  const mine=uid===net.myUid(), best=p.bestId>=0&&ITEMS[p.bestId]?ITEMS[p.bestId]:null;
  const fr=friendDocs.find(f=>f.members.includes(uid));
  const frBtn = mine?"" : fr ? (fr.status==="accepted"?'<button class="btn sm" disabled>Friends ✓</button>':'<button class="btn sm" disabled>Request pending</button>') : `<button class="btn sm green" data-addfriend="${esc(uid)}">Add Friend</button>`;
  const kv=[["Money",fmt(p.money||0)],["Total spins",(p.spins||0).toLocaleString("en-US")],["Rarest item",best?`<span class="tname t${best.t}">${esc(best.name)}</span>`:"None"],["Rebirths",p.rebirths||0],
    ["Achievements",(p.achN||0)+" / "+ACH.length],["Collection",(p.collPct||0)+"%"],["Trades",p.trades||0],["Joined",p.created?new Date(p.created).toLocaleDateString():"?"]];
  const pics=await loadPics(uid);
  openModal(`${safeImg(pics.banner)?`<div class="mbanner" style="background-image:url(${pics.banner})"></div>`:bnCss(p.banner||0)?`<div class="mbanner" style="background:${bnCss(p.banner||0)}"></div>`:""}<div style="text-align:center">${pfpHTML(uid,p.avatar||0,96)}<h2 style="margin:10px 0 2px">${pName(p)}</h2>
    <div class="muted">${esc(p.title||"")}</div><div style="margin:6px 0 14px"><span class="on ${isOnline(p)?"yes":""}"></span>${isOnline(p)?"Online":"Offline"}</div></div>
    <div class="kv">${kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">${mine?"":`<button class="btn sm blue" data-tradeuid="${esc(uid)}">Send Trade Invite</button>`}${frBtn}${mine||!(reportsLive()||amOwner())?"":`<button class="btn sm red" data-report="${esc(uid)}" data-rnick="${esc(p.nick||"")}">Report</button>`}${!mine&&amOwner()&&(safeImg(pics.pfp)||safeImg(pics.banner))?`<button class="btn sm red" data-rmpic="${esc(uid)}">Remove picture</button>`:""}<button class="btn sm" data-close style="margin-left:auto">Close</button></div>`);
}
document.addEventListener("click",async e=>{
  const pb=e.target.closest("[data-profile]"); if(pb){ openProfile(pb.dataset.profile); return; }
  const af=e.target.closest("[data-addfriend]"); if(af){ af.disabled=true; await addFriend(af.dataset.addfriend); return; }
  const tu=e.target.closest("[data-tradeuid]"); if(tu){ const p=await getPub(tu.dataset.tradeuid,true); closeModal(); sendInviteTo(p); return; }
  const fa=e.target.closest("[data-facc]"); if(fa){ fa.disabled=true; await net.acceptFriend(fa.dataset.facc).catch(()=>toast("Couldn't accept. Try again.")); return; }
  const fd=e.target.closest("[data-fdel]"); if(fd){ fd.disabled=true; await net.removeFriend(fd.dataset.fdel).catch(()=>toast("Couldn't remove. Try again.")); return; }
});

/* ---------- trade invites ---------- */
$("tInviteBtn").addEventListener("click",()=>{
  openModal(`<h2 style="margin-bottom:8px">Send Trade Invite</h2><p>Enter the nickname of the player you want to trade with.</p>
    <input type="text" id="invNick" maxlength="16" style="width:100%" aria-label="Nickname" autocomplete="off">
    <p class="muted" id="invMsg" style="font-size:14px;min-height:1.5em;margin:6px 0 10px"></p>
    <div style="display:flex;gap:8px"><button class="btn" data-close>Cancel</button><button class="btn blue" id="invSend">Send Invite</button></div>`);
  setTimeout(()=>$("invNick").focus(),50);
});
document.addEventListener("click",async e=>{
  if(e.target.id!=="invSend") return;
  const v=$("invNick").value.trim(); if(!v){ $("invMsg").textContent="Type a nickname."; return; }
  $("invMsg").textContent="Looking for "+v+"…";
  const p=await net.findByNick(v).catch(()=>null);
  if(!p){ $("invMsg").textContent="No player called "+v+"."; return; }
  const err=await sendInviteTo(p,true); if(err) $("invMsg").textContent=err; else closeModal();
});
document.addEventListener("keydown",e=>{ if(e.key==="Enter"&&e.target.id==="invNick") $("invSend").click(); });
function tradeWait(){ if(!G.FEATURES.u11) return 0; return Math.max(0,Math.ceil((G.TRADE_COOLDOWN-(Date.now()-(S.lastTradeAt||0)))/1000)); }
async function sendInviteTo(p,quiet){
  const say=m=>{ if(!quiet) toast(m); return m; };
  if(tradeWait()>0) return say("Trade cooldown: wait "+tradeWait()+" more seconds.");
  if(!p) return say("Player not found.");
  if(p.id===net.myUid()) return say("You can't trade with yourself.");
  if(S.escrow||activeTrade) return say("Finish your current trade first.");
  if(p.tradeFrom==="none") return say(p.nick+" has trade invites turned off.");
  if(p.tradeFrom==="friends"&&!isFriend(p.id)) return say(p.nick+" only accepts trades from friends.");
  if(!isOnline(p)) return say(p.nick+" is offline right now.");
  try{ await net.sendInvite(p.id,S.nick,p.nick); }catch(e){ return say("Couldn't send the invite."); }
  sfx("click"); toast("Trade invite sent to <b>"+esc(p.nick)+"</b>. It expires in 60 seconds.");
  return "";
}
function inviteAge(i){ return net.serverNowSync()-(i.at||net.serverNowSync()); }
function onInvites({incoming,outgoing}){
  for(const i of outgoing){
    if(i.status==="accepted" && i.trade && !invitesSeen.has(i.id)){ invitesSeen.add(i.id); net.deleteInvite(i.id).catch(()=>{}); if(!activeTrade) openTrade(i.trade); }
    else if(i.status==="declined" && !invitesSeen.has(i.id)){ invitesSeen.add(i.id); toast(esc(i.toNick||"They")+" declined your trade invite."); net.deleteInvite(i.id).catch(()=>{}); }
    else if(i.status==="pending" && inviteAge(i)>65000){ net.deleteInvite(i.id).catch(()=>{}); }
  }
  const live=incoming.filter(i=>i.status==="pending" && inviteAge(i)<60000);
  if(shownInvite && !live.some(i=>i.id===shownInvite)) hideInvite();
  if(!shownInvite && live.length && !activeTrade && S.settings.tradeFrom!=="none") showInvite(live[0]);
}
let invTimer=0;
function showInvite(i){
  shownInvite=i.id; const box=$("invite");
  box.innerHTML=`<b style="font-size:17px">${esc(i.fromNick)} wants to trade with you!</b>
    <div class="bar-track" style="margin:10px 0"><div class="bar-fill" id="invBar" style="width:100%;background:var(--blue)"></div></div>
    <div style="display:flex;gap:8px"><button class="btn green" style="flex:1" id="invAcc">Accept</button><button class="btn red" style="flex:1" id="invDec">Decline</button></div>
    <button class="btn sm" style="margin-top:8px;width:100%" data-profile="${esc(i.from)}">View profile</button>`;
  box.hidden=false; sfx("win",3);
  clearInterval(invTimer);
  invTimer=setInterval(()=>{ const left=60000-inviteAge(i); if(left<=0){ hideInvite(); return; } const b=$("invBar"); if(b) b.style.width=(left/600)+"%"; },250);
  $("invAcc").onclick=async()=>{
    if(tradeWait()>0){ hideInvite(); toast("Trade cooldown: wait "+tradeWait()+" more seconds."); net.setInvite(i.id,{status:"declined"}).catch(()=>{}); return; }
    hideInvite(); if(S.escrow||activeTrade){ toast("Finish your current trade first."); return; }
    try{ const tid=await net.createTrade(i.from,net.myUid(),i.fromNick,S.nick); await net.setInvite(i.id,{status:"accepted",trade:tid}); openTrade(tid); }
    catch(e){ toast("Couldn't start the trade. The invite may have expired."); }
  };
  $("invDec").onclick=()=>{ hideInvite(); net.setInvite(i.id,{status:"declined"}).catch(()=>{}); };
}
function hideInvite(){ $("invite").hidden=true; shownInvite=null; clearInterval(invTimer); }

/* ---------- the trading window ---------- */
let cdTimer=0;
function side(t){ return t.a===net.myUid()?"A":"B"; }
function other(s){ return s==="A"?"B":"A"; }
async function recoverTrade(){
  if(!S.escrow) return;
  const t=await net.getTrade(S.escrow.tid).catch(()=>undefined);
  if(t===undefined) return;           // offline: try again next load
  if(!t || t.status==="cancelled"){ G.escrowReturn(S); save(); cloudSave(true); toast("An unfinished trade was cancelled. Your items are back."); renderTop(); return; }
  if(t.status==="done"){ applyDone(t); return; }
  if(net.serverNowSync()-(t.created||0)>15*60000){ await net.updateTrade(t.id,{status:"cancelled"}).catch(()=>{}); G.escrowReturn(S); save(); cloudSave(true); return; }
  openTrade(t.id);
}
function openTrade(tid){
  if(activeTrade && activeTrade!==tid) return;
  if(!G.escrowStart(S,tid)){ toast("Finish your current trade first."); return; }
  stopAuto(); activeTrade=tid; save(); cloudSave(true);
  $("tradeOvl").hidden=false; $("tradeBox").innerHTML='<p class="muted">Opening trade…</p>';
  if(tradeUnsub) tradeUnsub();
  tradeUnsub=net.watchTrade(tid,onTrade);
}
function closeTrade(){ if(tradeUnsub) tradeUnsub(); tradeUnsub=null; activeTrade=null; lastTrade=null; clearInterval(cdTimer); $("tradeOvl").hidden=true; renderTop(); if(view==="inventory") renderInv(); if(view==="trade") renderTrade(); }
function applyDone(t){
  const sd=side(t), o=other(sd);
  if(t["applied"+sd]){ S.escrow=null; save(); return; }
  if(!S.escrow||S.escrow.tid!==t.id) return;
  G.escrowFinish(S,t["offer"+o],t[o.toLowerCase()+"Nick"],Date.now()); S.lastTradeAt=Date.now();
  G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); G.checkCollection(S);
  save(); cloudSave(true); publishNow();
  net.updateTrade(t.id,{["applied"+sd]:true}).catch(()=>{});
  sfx("win",5); confetti(140,["#2bd96b","#3a7bff","#fff"]); toast("<b>Trade complete!</b> The items are in your inventory.");
}
function onTrade(t){
  if(!t){ G.escrowReturn(S); save(); cloudSave(true); closeTrade(); return; }
  lastTrade=t; const sd=side(t), o=other(sd);
  if(t.status==="done"){ applyDone(t); closeTrade(); return; }
  if(t.status==="cancelled"){ if(S.escrow&&S.escrow.tid===t.id){ G.escrowReturn(S); save(); cloudSave(true); } toast("The trade was cancelled. Your items are back."); closeTrade(); return; }
  // both confirmed: player A starts the 5 second countdown
  renderTradeWin(t);
  if(t.status==="open" && t.confA && t.confB && sd==="A") setTimeout(()=>{ if(lastTrade===t) net.updateTrade(t.id,{status:"countdown",cdAt:"SERVER"}).catch(()=>{}); },0);
}
function offerList(off,mine){
  const o=G.validOffer(off), keys=Object.keys(o.items);
  let h=keys.map(k=>{const it=ITEMS[+k]; return `<div class="oitem t${it.t}">${art(it)}<span><span class="tname">${esc(it.name)}</span> x${o.items[k]}</span><span class="v">${fmt(it.price*o.items[k])}</span>${mine?`<button class="btn sm" data-tremove="${k}" aria-label="Remove one">−1</button>`:""}</div>`}).join("");
  if(o.money) h+=`<div class="oitem t1"><span class="tname">Money</span><span class="v">${fmt(o.money)}</span></div>`;
  return h||'<p class="muted" style="margin:0">Nothing offered yet.</p>';
}
function renderTradeWin(t){
  if(t!==lastTrade) return;
  const sd=side(t), o=other(sd), theirNick=t[o.toLowerCase()+"Nick"], myOff=t["offer"+sd], thOff=t["offer"+o];
  const cd=t.status==="countdown", myConf=t["conf"+sd], thConf=t["conf"+o];
  const pickRows=Object.entries(S.inv).filter(([k,e])=>!e.lock).map(([k,e])=>({it:ITEMS[+k],q:e.q})).sort((a,b)=>b.it.t-a.it.t||b.it.price-a.it.price);
  const box=$("tradeBox"), keepScroll=box.querySelector(".pick")?box.querySelector(".pick").scrollTop:0;
  box.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>Trading with ${esc(theirNick)}${tagFor(theirNick)}</h2><button class="btn sm" data-profile="${esc(t[o.toLowerCase()])}">View profile</button></div>
    <div class="tstatus" id="tStatus"></div>
    <div class="two">
      <div><h3 style="margin-bottom:8px">Your offer · ${fmt(G.offerValue(G.validOffer(myOff)))} ${myConf?'<span style="color:var(--good)">✓ confirmed</span>':""}</h3>
        <div class="offer ${myConf?"ok":""}">${offerList(myOff,!cd)}</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><input type="text" inputmode="numeric" id="tMoney" placeholder="Money to offer" value="${S.escrow?S.escrow.money||"":""}" style="flex:1 1 140px" ${cd?"disabled":""} aria-label="Money to offer"><button class="btn sm" id="tMoneyBtn" ${cd?"disabled":""}>Set money</button></div>
        <div class="muted" style="font-size:13px;margin-top:4px">You have ${fmt(S.money+(S.escrow?S.escrow.money:0))} in total.</div>
        <h3 style="margin:14px 0 4px">Add from your inventory</h3><div class="muted" style="font-size:13px">Locked items can't be traded.</div>
        <div class="pick">${pickRows.length?pickRows.map(({it,q})=>`<div class="oitem t${it.t}">${art(it)}<span><span class="tname">${esc(it.name)}</span> x${q}</span><span class="v">${fmt(it.price)}</span><button class="btn sm" data-tadd="${it.id}" ${cd?"disabled":""}>+1</button></div>`).join(""):'<p class="muted">No tradeable items.</p>'}</div>
      </div>
      <div><h3 style="margin-bottom:8px">${esc(theirNick)}'s offer · ${fmt(G.offerValue(G.validOffer(thOff)))} ${thConf?'<span style="color:var(--good)">✓ confirmed</span>':""}</h3>
        <div class="offer ${thConf?"ok":""}">${offerList(thOff,false)}</div>
      </div>
    </div>
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
      <button class="btn ${myConf?"":"green"}" id="tConf" style="flex:1" ${cd?"disabled":""}>${myConf?"Unconfirm":"Confirm trade"}</button>
      <button class="btn red" id="tCancel" style="flex:1">Cancel trade</button></div>
    <p class="muted" style="font-size:13px;margin:10px 0 0">Both players must confirm. If anyone changes their offer, both confirmations reset. After both confirm, there's a 5 second countdown where either player can still cancel.</p>`;
  const pk=box.querySelector(".pick"); if(pk) pk.scrollTop=keepScroll;
  clearInterval(cdTimer);
  const st=()=>{ const el=$("tStatus"); if(!el) return;
    if(!cd){ el.textContent = myConf&&thConf?"Both confirmed!":myConf?"Waiting for "+theirNick+" to confirm…":thConf?theirNick+" confirmed. Your turn!":""; return; }
    const left=Math.max(0,5000-(net.serverNowSync()-(t.cdAt||net.serverNowSync())));
    el.innerHTML=`<span style="color:var(--good)">Trading in ${Math.ceil(left/1000)}…</span>`;
    if(left<=0 && (sd==="A" || net.serverNowSync()-(t.cdAt||0)>8000)) net.finishTrade(t.id).catch(()=>{});
  };
  st(); if(cd) cdTimer=setInterval(st,200);
}
async function pushOffer(){
  if(!lastTrade||!S.escrow) return;
  const sd=side(lastTrade);
  save();
  await net.updateTrade(lastTrade.id,{["offer"+sd]:{items:{...S.escrow.items},money:S.escrow.money},confA:false,confB:false}).catch(()=>toast("Couldn't update the offer."));
}
$("tradeBox").addEventListener("click",async e=>{
  const b=e.target.closest("button"); if(!b||!lastTrade) return;
  const cd=lastTrade.status==="countdown";
  if(b.dataset.tadd && !cd){ if(G.escrowAdd(S,+b.dataset.tadd,1)){ sfx("click"); await pushOffer(); } }
  else if(b.dataset.tremove && !cd){ if(G.escrowRemove(S,+b.dataset.tremove,1)){ sfx("click"); await pushOffer(); } }
  else if(b.id==="tMoneyBtn" && !cd){ const v=$("tMoney").value.replace(/[^0-9]/g,""); if(G.escrowMoney(S,v===""?0:+v)){ renderTop(); await pushOffer(); } else toast("You don't have that much money."); }
  else if(b.id==="tConf" && !cd){ const sd=side(lastTrade); await net.updateTrade(lastTrade.id,{["conf"+sd]:!lastTrade["conf"+sd]}).catch(()=>{}); }
  else if(b.id==="tCancel"){ b.disabled=true; await net.updateTrade(lastTrade.id,{status:"cancelled"}).catch(()=>{ b.disabled=false; toast("Couldn't cancel. Try again."); }); }
});

/* ---------- TRADE page ---------- */
function playerRow(p,extra){
  return `<div class="prow">${pfpHTML(p.id,p.avatar||0,36)}<div><button class="nk" data-profile="${esc(p.id)}">${pName(p)}</button><span class="sub"><span class="on ${isOnline(p)?"yes":""}"></span>${isOnline(p)?"Online":"Offline"} · ${esc(p.title||"")}</span></div><div class="act">${extra||""}</div></div>`;
}
function tradeBtn(p){ return p.id===net.myUid()?'<span class="muted">You</span>':`<button class="btn sm blue" data-tradeuid="${esc(p.id)}">Trade</button>`; }
async function loadOnlineList(){
  if(SAFE){ $("tOnlineH").style.display="none"; $("tOnline").style.display="none"; return; }
  const l=ONLINE?ONLINE_LIST.filter(p=>p.nick).slice(0,50):await net.listOnline().catch(()=>null);
  if(!l){ $("tOnline").innerHTML='<span class="muted">Couldn\'t load players.</span>'; return; }
  $("tOnline").innerHTML=l.length?l.map(p=>playerRow(p,tradeBtn(p))).join(""):'<span class="muted">Nobody else is online.</span>';
}
async function renderTrade(){
  loadOnlineList();
  const ts=await net.myTrades().catch(()=>[]);
  const done=ts.filter(t=>t.status==="done").sort((a,b)=>(b.created||0)-(a.created||0));
  const desc=o=>{ const v=G.validOffer(o), parts=Object.keys(v.items).map(k=>esc(ITEMS[+k].name)+" x"+v.items[k]); if(v.money) parts.push(fmt(v.money)); return parts.join(", ")||"nothing"; };
  $("tHist").innerHTML=done.length?done.map(t=>{const sd=side(t),o=other(sd); return `<div><b>With ${esc(t[o.toLowerCase()+"Nick"])}</b> <span class="muted">${t.created?new Date(t.created).toLocaleString():""}</span><br>You gave: ${desc(t["offer"+sd])}<br>You got: ${desc(t["offer"+o])}</div>`}).join(""):'<span class="muted">No trades yet.</span>';
}
function searchBox(inputId,outId,rowFn){
  let tm=0;
  $(inputId).addEventListener("input",()=>{ clearTimeout(tm); const v=$(inputId).value.trim();
    if(v.length<2){ $(outId).innerHTML=""; return; }
    tm=setTimeout(async()=>{ const r=await net.searchNick(v).catch(()=>[]); if($(inputId).value.trim()!==v) return;
      $(outId).innerHTML=r.length?r.map(rowFn).join(""):'<span class="muted">No players found.</span>'; },300);
  });
}
searchBox("tSearch","tResults",p=>playerRow(p,tradeBtn(p)));

/* ---------- FRIENDS ---------- */
async function addFriend(uid){
  if(uid===net.myUid()) return;
  try{ await net.sendFriend(uid); toast("Friend request sent!"); closeModal(); }catch(e){ toast("Couldn't send the request."); }
}
function onFriends(list){
  const me=net.myUid();
  const newReqs=list.filter(f=>f.status==="pending"&&f.to===me);
  if(friendDocs.length && newReqs.some(r=>!friendDocs.some(o=>o.id===r.id))) toast("You have a new friend request!");
  friendDocs=list; friendReqs=newReqs.length; renderNav();
  if(view==="friends"){ renderFriends(); if($("fSearch").value.trim().length>=2) $("fSearch").dispatchEvent(new Event("input")); }
}
async function renderFriends(){
  const me=net.myUid(), other=f=>f.members.find(x=>x!==me);
  const acc=friendDocs.filter(f=>f.status==="accepted"), inc=friendDocs.filter(f=>f.status==="pending"&&f.to===me), out=friendDocs.filter(f=>f.status==="pending"&&f.from===me);
  const pubs=await Promise.all(friendDocs.map(f=>getPub(other(f))));
  const P=new Map(friendDocs.map((f,i)=>[f.id,pubs[i]||{id:other(f),nick:"Player"}]));
  $("fCount").textContent=acc.length?"("+acc.length+")":"";
  const sorted=acc.slice().sort((a,b)=>isOnline(P.get(b.id))-isOnline(P.get(a.id)));
  $("fList").innerHTML=acc.length?sorted.map(f=>{const p=P.get(f.id); return playerRow(p,`<button class="btn sm blue" data-tradeuid="${esc(p.id)}">Trade</button><button class="btn sm" data-fdel="${esc(f.id)}">Remove</button>`)}).join(""):'<span class="muted">No friends yet. Search for a player to add them.</span>';
  $("fReqs").innerHTML=(inc.length||out.length)?inc.map(f=>playerRow(P.get(f.id),`<button class="btn sm green" data-facc="${esc(f.id)}">Accept</button><button class="btn sm red" data-fdel="${esc(f.id)}">Decline</button>`)).join("")+out.map(f=>playerRow(P.get(f.id),`<span class="muted">Sent</span><button class="btn sm" data-fdel="${esc(f.id)}">Cancel</button>`)).join(""):'<span class="muted">No requests.</span>';
}
searchBox("fSearch","fResults",p=>{
  const me=net.myUid(); if(p.id===me) return playerRow(p,'<span class="muted">You</span>');
  const f=friendDocs.find(x=>x.members.includes(p.id));
  return playerRow(p, f?`<span class="muted">${f.status==="accepted"?"Friends":"Pending"}</span>`:`<button class="btn sm green" data-addfriend="${esc(p.id)}">Add Friend</button>`);
});

/* ---------- LEADERBOARDS ---------- */
const LB=[["money","Richest",p=>fmt(p.money||0)],["spins","Most spins",p=>(p.spins||0).toLocaleString("en-US")],
  ["bestScore","Rarest item",p=>{const it=ITEMS[p.bestId]; return it?`<span class="tname t${it.t}">${esc(it.name)}</span> <span class="muted">${oneIn(1/(p.bestScore||1))}</span>`:"—"}],
  ["rebirths","Most rebirths",p=>p.rebirths||0],["collPct","Collection",p=>(p.collPct||0)+"%"],["trades","Most trades",p=>p.trades||0],["earned","Total earned",p=>fmt(p.earned||0)],["level","Highest level",p=>"Level "+(p.s2_level||1)]];
let lbField="money";
$("lbTabs").addEventListener("click",e=>{ const b=e.target.closest("[data-lb]"); if(b){ lbField=b.dataset.lb; renderLB(); } });
async function renderLB(){
  $("lbTabs").innerHTML=LB.map(([k,n])=>`<button data-lb="${k}" aria-pressed="${k===lbField}">${n}</button>`).join("");
  const def=LB.find(x=>x[0]===lbField); $("lbHead").textContent=def[1];
  renderFeed();
  const f0=lbField, c=lbCache[f0];
  const rows0=(c&&Date.now()-c.t<(SAFE?300000:60000))?c.rows:await within(net.leaderboard("s2_"+f0,SAFE?13:55).catch(e=>{ noteErr(e); return null; }),8000,null);
  if(rows0&&!(c&&c.rows===rows0)) lbCache[f0]={rows:rows0,t:Date.now()};
  const rows=rows0?rows0.filter(p=>!isOwnerNick(p.nick)).slice(0,SAFE?10:50):null;   // CrazyGames: top 10 only. Owners are hidden from leaderboards, so it stays fair
  if(lbField!==def[0]) return;
  $("lbBody").innerHTML=!rows?'<tr><td colspan="3" class="muted">Couldn\'t load the leaderboard.</td></tr>':rows.length?rows.map((p,i)=>`<tr class="${p.id===net.myUid()?"me":""}"><td>${i+1}</td><td><span class="on ${isOnline(p)?"yes":""}"></span><button class="nk" data-profile="${esc(p.id)}">${pName(p)}</button></td><td>${def[2](p)}</td></tr>`).join(""):'<tr><td colspan="3" class="muted">No players yet.</td></tr>';
}

const lbCache={};
/* ---------- settings: online + account ---------- */
$("sAnn").addEventListener("change",e=>{ S.settings.annSound=e.target.checked; save(); });
$("sTrade").addEventListener("change",e=>{ S.settings.tradeFrom=e.target.value; save(); publishNow(); });
function renderAccount(){
  $("sLangPanel").hidden=!U13; if(U13) $("sLang").value=S.settings.lang||"en";
  if(CG&&U13) $("sAccPanel").hidden=true;   // CrazyGames saves for us: Languages replaces Account and login there
  if(CG) $("sLinkRow").style.display="none";
  if(SAFE){ const r=$("sAnnShow").closest(".set"); if(r) r.style.display="none"; }
  $("sAnn").checked=S.settings.annSound; $("sTrade").value=S.settings.tradeFrom;
  if(CG){ $("sAcc").textContent="Your game is saved in this browser. To move it to another device, copy your save code below."; return; }
  $("sAcc").textContent = ME.google ? "Your game is saved to "+ME.email+". Use Log in with Google on any device to play it." : "Right now your game only lives in this browser. Log in with Google to keep it safe and play on other devices.";
  $("sLink").hidden=ME.google;
  renderRestore("sRestore");
}
$("sLink").addEventListener("click",async()=>{
  $("sAccMsg").textContent="Opening Google…";
  const r=await net.loginGoogle();
  if(r.ok){ ME={...ME,...r}; renderAccount(); $("sAccMsg").textContent="Done! Your game is now saved to "+r.email+". Use Log in with Google on any device."; return; }
  if(r.code==="has-game"){
    $("sAccMsg").textContent="";
    openModal(`<h2>That Google account already has a game</h2><p>Do you want to switch to it?</p><p class="muted">This game (<b>${esc(S.nick)}</b>, ${S.stats.spins.toLocaleString("en-US")} spins) stays saved on this device. You can bring it back anytime from <b>Settings → Account</b>.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-close>Stay here</button><button class="btn blue" id="gYes">Switch</button></div>`);
    return;
  }
  $("sAccMsg").textContent = r.code==="mock-mode" ? "Google login doesn't work in test mode." : r.code==="auth/popup-closed-by-user" ? "The Google window was closed." : "Couldn't log in ("+r.code+").";
});
document.addEventListener("click",async e=>{
  if(e.target.id!=="gYes") return;
  e.target.disabled=true;
  try{ localStorage.setItem(KEY+":"+net.myUid(),JSON.stringify(S)); }catch(err){}
  await cloudSave(true); const r=await net.switchToGoogle();
  if(r.ok) location.reload(); else { closeModal(); $("sAccMsg").textContent="Couldn't switch ("+r.code+")."; }
});

/* ---------- restore a game saved on this device by another account ---------- */
function orphans(){
  const out=[];
  try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(!k||!k.startsWith(KEY+":")) continue;
    if(k.slice(KEY.length+1)===net.myUid()) continue;
    try{ const s=JSON.parse(localStorage.getItem(k)); if(s&&s.v===1&&s.nick&&s.stats) out.push({key:k,s}); }catch(e){} } }catch(e){}
  return out.sort((a,b)=>b.s.stats.spins-a.s.stats.spins);
}
function renderRestore(el){
  const list=orphans();
  $(el).innerHTML = list.length ? `<div class="restore"><b>Games found on this device</b>${list.map(o=>`<button class="btn sm green" data-restore="${esc(o.key)}">Restore ${esc(o.s.nick)} · ${o.s.stats.spins.toLocaleString("en-US")} spins · ${fmt(o.s.money)}</button>`).join("")}</div>` : "";
}
let restoring=null;
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-restore]"); if(!b) return;
  restoring=orphans().find(o=>o.key===b.dataset.restore); if(!restoring) return;
  const cur = S ? `<p class="muted">Your current game (<b>${esc(S.nick)}</b>, ${S.stats.spins.toLocaleString("en-US")} spins) will be replaced by it.</p>` : "";
  openModal(`<h2>Restore ${esc(restoring.s.nick)}?</h2><p>Bring this game into the account you're logged in with now.</p>${cur}
    <div id="rsNickBox"></div><p class="muted" id="rsMsg" style="font-size:14px;min-height:1.5em"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-close>Cancel</button><button class="btn green" id="rsYes">Restore</button></div>`);
});
document.addEventListener("click",async e=>{
  if(e.target.id!=="rsYes"||!restoring) return;
  const box=$("rsNickBox"), inp=$("rsNick");
  const nick = inp ? inp.value.trim() : restoring.s.nick;
  if(!NICK_RE.test(nick)){ $("rsMsg").textContent="Use 3 to 16 letters, numbers or _."; return; }
  e.target.disabled=true; $("rsMsg").textContent="Restoring…";
  const r=await net.claimNick(nick, S?S.nick:null).catch(()=>"error");
  e.target.disabled=false;
  if(r==="taken"){
    $("rsMsg").textContent="";
    box.innerHTML=`<p><b>${esc(nick)}</b> is still used by the old account, so pick a nickname for the restored game:</p><input type="text" id="rsNick" maxlength="16" style="width:100%" value="${esc(restoring.s.nick)}_2" aria-label="New nickname">`;
    return;
  }
  if(r!=="ok"){ $("rsMsg").textContent="Couldn't connect. Try again."; return; }
  const s=restoring.s; if(s.escrow) G.escrowReturn(s);
  s.nick=nick; s.id=net.myUid();
  stopAuto(); S=fix(s); shownMoney=S.money;
  try{ localStorage.removeItem(restoring.key); }catch(err){}
  restoring=null; save(); await cloudSave(true); await publishNow();
  closeModal(); $("welcome").hidden=true; boot();
  toast("<b>Welcome back, "+esc(S.nick)+"!</b> Your game is restored.");
});

/* ================= OWNERS: tags, admin panel, events, bans, maintenance ================= */
const OWNERS=["abtinowner","abtinowner_2","abtinowner_3"];
const isOwnerNick=n=>OWNERS.includes(String(n||"").toLowerCase());
const amOwner=()=>!!S && isOwnerNick(S.nick);
const OTAG='<span class="otag">OWNER</span>';
const CO_OWNERS=[];   // edith was removed as co-owner in Update 11
const isCoNick=n=>CO_OWNERS.includes(String(n||"").toLowerCase());
const amCo=()=>!!S && isCoNick(S.nick);
const CTAG='<span class="ctag">CO-OWNER</span>';
const tagFor=n=>isOwnerNick(n)?OTAG:isCoNick(n)?CTAG:"";
const ownerTag=p=>p?tagFor(p.nick):"";
let CFG={}, BLOCKED=false, cmdDone=new Set();
const EVENTS={luck100:"100x LUCK EVENT",free:"FREE SPINS EVENT",money2:"DOUBLE MONEY EVENT",secret:"SECRET ITEM EVENT",abuse:"ADMIN ABUSE EVENT"};
const EV_TXT={luck100:"Everyone gets 100x luck",free:"Every machine is free to spin",money2:"Selling gives double money",secret:"1 in 50 spins gives a Secret item",abuse:"ALL events at once!"};

/* ---------- blocking screens: ban, kick, maintenance ---------- */
let blockKind="";
function showBlock(kind,title,msg,canReload){
  blockKind=kind; stopAuto(); $("blockTitle").textContent=title; $("blockMsg").textContent=msg; $("blockBtn").hidden=!canReload; $("block").hidden=false;
  if(kind!=="maint") BLOCKED=true;
}
function hideBlock(kind){ if(blockKind===kind){ $("block").hidden=true; blockKind=""; } }
function banActive(b){ return b && b.until && b.until>net.serverNowSync(); }
function banText(b){ return (b.until>253000000000000?"You are banned permanently.":"You are banned until "+new Date(b.until).toLocaleString()+".")+(b.reason?" Reason: "+b.reason:""); }

/* ---------- worldwide config: events, server luck, gifts, maintenance ---------- */
function eventActive(){ const e=CFG.event; return e&&e.type&&e.until>net.serverNowSync()?e:null; }
function serverLuck(){ const l=CFG.serverLuck; return l&&l.until>net.serverNowSync()&&l.mult>1?l:null; }
function applyWorld(){
  const e=eventActive(), t=e?e.type:"", sl=serverLuck();
  G.setWorld({ luck:(sl?sl.mult:1)*((t==="luck100"||t==="abuse")?100:1), free:t==="free"||t==="abuse", money:(t==="money2"||t==="abuse")?2:1, secret:(t==="secret"||t==="abuse")?0.02:0 });
  const parts=[], left=u=>{ const s=Math.max(0,Math.ceil((u-net.serverNowSync())/1000)); const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60; return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(x).padStart(2,"0"); };
  if(e) parts.push(`<span class="${t==="abuse"?"abuse":""}">🎉 ${EVENTS[t]||"EVENT"} · ${esc(EV_TXT[t]||"")} · ends in <b>${left(e.until)}</b></span>`);
  if(sl) parts.push(`<span>🍀 SERVER LUCK x${+sl.mult} · ends in <b>${left(sl.until)}</b></span>`);
  if(CFG.maintenance && amOwner()) parts.push('<span>🛠 Maintenance mode is ON (only owners can play)</span>');
  $("evBar").innerHTML=parts.join(""); $("evBar").hidden=!parts.length;
}
function onConfig(c){
  CFG=c||{};
  if(CFG.maintenance && !amOwner()) showBlock("maint","🛠 Maintenance",CFG.mMsg||"The game is being updated. Come back soon!",false);
  else hideBlock("maint");
  applyWorld(); claimGift(); if(view==="chat") drawChatSoon();
  if(S){ renderTop(); if(view==="spin") renderSpin(); }
}
function claimGift(){
  const g=CFG.gift; if(!S||!g||!g.id||BLOCKED) return;
  S.gifts=S.gifts||[]; if(S.gifts.includes(g.id) || net.serverNowSync()>g.until) return;
  S.gifts.push(g.id); S.gifts=S.gifts.slice(-50);
  const got=[];
  if(g.money>0){ S.money+=g.money; S.stats.earned+=g.money; got.push(fmt(g.money)); }
  if(g.free>0){ S.free+=g.free; got.push(g.free+" free spins"); }
  if(g.itemId!=null && ITEMS[g.itemId]){ const q=Math.max(1,Math.min(1000,g.qty||1)); for(let i=0;i<q;i++) G.addItem(S,g.itemId,Date.now()); got.push(ITEMS[g.itemId].name+" x"+q); }
  if(got.length){ toast("<b>🎁 Gift from the owners!</b> "+esc(got.join(", "))); sfx("win",5); confetti(150,["#ffc53d","#ff3b4f","#fff"]); }
  G.checkCollection(S); save(); cloudSave(true); renderTop();
}
setInterval(()=>{ if(net&&S){ applyWorld(); const f=newLive()||amOwner()||earlyAccess(), f2=u11Live()||amOwner()||earlyAccess();
  if(G.FEATURES.newTiers!==f||G.FEATURES.u11!==f2){ G.setFeatures({newTiers:f,u11:f2}); renderNav(); if((view==="crafter"&&!f)||((view==="pets"||view==="chat")&&!f2)) go("spin"); else renderView(); } } },1000);

/* ---------- owner commands arriving for this player ---------- */
function onCmds(list){
  if(!S) return;
  list.sort((a,b)=>((a.at&&a.at.toMillis?a.at.toMillis():a.at)||0)-((b.at&&b.at.toMillis?b.at.toMillis():b.at)||0));
  for(const c of list){
    if(cmdDone.has(c.id)) continue; cmdDone.add(c.id);
    if(c.type==="removePfp"){ net.deleteCmd(c.id).catch(()=>{}); if(net.rtdbOk()){ net.setPic("pfp",null).catch(()=>{}); net.setPic("banner",null).catch(()=>{}); } picCache.delete(net.myUid()); toast("An owner removed your profile picture."); renderTop(); continue; }
    if(c.type==="kick"){ net.deleteCmd(c.id).catch(()=>{}); cloudSave(true); showBlock("kick","You were kicked","An owner disconnected you."+(c.reason?" Reason: "+c.reason:""),true); return; }
    const msg=G.applyCmd(S,c,Date.now());
    if(msg) toast("<b>👑 "+esc(msg)+"</b>");
    net.deleteCmd(c.id).catch(()=>{});
  }
  G.checkCollection(S); save(); cloudSave(true); publishNow(); renderTop(); if(view!=="settings") renderView();
}

/* ---------- announcements filter setting ---------- */
function annVisible(a){ if(a.kind==="msg") return true; const sh=S&&S.settings.annShow; return !sh || sh[a.tier-4]!==false; }
function renderAnnShow(){
  const sh=S.settings.annShow||[true,true,true,true,true,true];
  $("sAnnShow").innerHTML=TIERS.map((_,t)=>t).slice(4).filter(t=>t<=G.maxRollTier()).map(t=>`<label class="t${t}"><input type="checkbox" data-ann="${t}" ${sh[t-4]!==false?"checked":""}><span class="tname">${TIERS[t].n}</span></label>`).join("");
}
$("sAnnShow").addEventListener("change",e=>{ const c=e.target.closest("[data-ann]"); if(!c) return; S.settings.annShow=S.settings.annShow||[true,true,true,true,true,true]; S.settings.annShow[+c.dataset.ann-4]=c.checked; save(); });

/* ---------- ADMIN PANEL ---------- */
let AT=null; // target player {id,nick} or null = me
function itemOptions(withNone){
  return (withNone?'<option value="">No item</option>':"")+TIERS.map((t,ti)=>`<optgroup label="${t.n}">${ITEMS.filter(i=>i.t===ti).map(i=>`<option value="${i.id}">${esc(i.name)}${i.ex?" (exclusive)":""}</option>`).join("")}</optgroup>`).join("");
}
function renderAdminBtn(){ $("adminBtn").hidden=!amOwner(); $("reportBtn").hidden=!amOwner(); if(amOwner()){ startReports(); startRequests(); } $("coBtn").hidden=!(amCo()&&G.FEATURES.newTiers); }
$("adminBtn").addEventListener("click",()=>{ if(amOwner()) openAdmin(); });
function openAdmin(){
  const fx=S.adminFx||{}, ev=eventActive(), sl=serverLuck(), opts=itemOptions(false);
  $("adminBox").innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>👑 Admin Panel</h2><button class="btn sm" id="adClose">Close</button></div>
  <div class="agrid">
    <div class="abox"><h3>Target player</h3>
      <div class="arow"><input type="text" id="adTarget" placeholder="Nickname (empty = you)" value="${AT?esc(AT.nick):""}" aria-label="Target nickname"><button class="btn sm blue" data-ad="find">Select</button></div>
      <div id="adTgt" class="muted" style="font-size:14px">Target: <b>${AT?esc(AT.nick):"You ("+esc(S.nick)+")"}</b></div>
      <div class="arow" style="margin-top:10px"><button class="btn sm" data-ad="inspect">🔍 Player Inspector</button></div>
      <div class="aout" id="adInspect"></div>
    </div>
    <div class="abox"><h3>Money, items, rebirths</h3>
      <div class="arow"><input type="text" inputmode="numeric" id="adMoney" placeholder="Amount"><button class="btn sm green" data-ad="money+">Give money</button><button class="btn sm red" data-ad="money-">Remove</button></div>
      <div class="arow"><select id="adItem" aria-label="Item">${opts}</select></div>
      <div class="arow"><input type="text" inputmode="numeric" id="adQty" placeholder="Quantity" value="1"><button class="btn sm green" data-ad="item+">Give item</button><button class="btn sm red" data-ad="item-">Remove item</button></div>
      <div class="arow"><input type="text" inputmode="numeric" id="adReb" placeholder="Rebirths" value="1"><button class="btn sm green" data-ad="reb">Give rebirths</button></div>
      <div class="arow"><input type="text" inputmode="numeric" id="adFree" placeholder="Free spins" value="100"><button class="btn sm green" data-ad="free">Give free spins</button></div>
    </div>
    <div class="abox"><h3>Kick and ban</h3>
      <div class="arow"><input type="text" id="adReason" placeholder="Reason (optional)" maxlength="100"></div>
      <div class="arow"><button class="btn sm red" data-ad="kick">Kick player</button></div>
      <div class="arow"><select id="adBanDur" aria-label="Ban length"><option value="1">1 hour</option><option value="24">1 day</option><option value="168">7 days</option><option value="720">30 days</option><option value="perm">Permanent</option></select><button class="btn sm red" data-ad="ban">Ban</button><button class="btn sm green" data-ad="unban">Unban</button></div>
    </div>
    <div class="abox"><h3>My powers</h3>
      <div class="arow"><button class="btn sm ${fx.inf?"green":""}" data-ad="inf">Infinite spins: ${fx.inf?"ON":"OFF"}</button></div>
      <div class="arow"><input type="text" inputmode="decimal" id="adLuck" placeholder="Luck multiplier" value="${fx.luck||""}"><button class="btn sm blue" data-ad="luck">Set luck</button><button class="btn sm" data-ad="luck0">Reset</button></div>
      <div class="arow"><select id="adForce" aria-label="Force roll item">${opts}</select><button class="btn sm blue" data-ad="force">Force next roll</button></div>
      <div class="muted" style="font-size:13px;margin-bottom:8px">${fx.force!=null&&ITEMS[fx.force]?"Next spin gives: <b>"+esc(ITEMS[fx.force].name)+"</b>":"No forced roll set."}</div>
      <div class="arow"><button class="btn sm blue" data-ad="unlock">Unlock all 50 machines</button></div>
    </div>
    <div class="abox"><h3>Server</h3>
      <div class="arow"><input type="text" id="adMsg" placeholder="Global message to everyone" maxlength="200"><button class="btn sm blue" data-ad="msg">Send</button></div>
      <div class="arow"><input type="text" inputmode="decimal" id="adSL" placeholder="Luck x" value="5"><input type="text" inputmode="numeric" id="adSLm" placeholder="Minutes" value="15"><button class="btn sm green" data-ad="sl">Start Server Luck</button></div>
      <div class="arow"><span class="muted" style="font-size:13px">${sl?"Server Luck x"+sl.mult+" is running.":"No Server Luck running."}</span>${sl?'<button class="btn sm red" data-ad="sl0">Stop</button>':""}</div>
      <div class="arow"><input type="text" id="adMM" placeholder="Maintenance message" value="${esc(CFG.mMsg||"")}" maxlength="150"><button class="btn sm ${CFG.maintenance?"red":""}" data-ad="maint">Maintenance: ${CFG.maintenance?"ON":"OFF"}</button></div>
    </div>
    <div class="abox"><h3>🎁 Global gift (online players, 3 min)</h3>
      <div class="arow"><input type="text" inputmode="numeric" id="adGM" placeholder="Money"><input type="text" inputmode="numeric" id="adGF" placeholder="Free spins"></div>
      <div class="arow"><select id="adGI" aria-label="Gift item">${itemOptions(true)}</select><input type="text" inputmode="numeric" id="adGQ" placeholder="Qty" value="1" style="flex:0 1 70px"></div>
      <div class="arow"><button class="btn sm green" data-ad="gift">Send gift to everyone</button></div>
    </div>
    <div class="abox"><h3>🎉 Events</h3>
      <div class="arow"><input type="text" inputmode="numeric" id="adEvMin" placeholder="Minutes" value="10"></div>
      <div class="arow">${Object.entries(EVENTS).map(([k,n])=>`<button class="btn sm ${k==="abuse"?"acc":"blue"}" data-ev="${k}">${n}</button>`).join("")}</div>
      <div class="arow"><span class="muted" style="font-size:13px">${ev?"Running: "+EVENTS[ev.type]:"No event running."}</span>${ev?'<button class="btn sm red" data-ad="ev0">Stop event</button>':""}</div>
    </div>
  </div>
  <p class="muted" id="adOut" style="min-height:1.5em;margin:12px 0 0"></p>`;
  $("adminOvl").hidden=false;
}
const num=id=>{ const v=String($(id).value).replace(/[^0-9.]/g,""); return v===""?NaN:+v; };
function adSay(m){ const o=$("adOut"); if(o) o.textContent=m; toast(esc(m)); }
async function toTarget(cmd,label){
  if(!AT){ const m=G.applyCmd(S,cmd,Date.now()); G.checkCollection(S); save(); cloudSave(true); publishNow(); renderTop(); adSay(m||label); return; }
  try{ await net.sendCmd(AT.id,cmd); adSay(label+" → "+AT.nick); }catch(e){ adSay("Failed: "+(e.code||e.message)); }
}
$("adminBox").addEventListener("click",async e=>{
  const b=e.target.closest("button"); if(!b||!amOwner()) return;
  if(b.id==="adClose"){ $("adminOvl").hidden=true; return; }
  const a=b.dataset.ad, ev=b.dataset.ev; S.adminFx=S.adminFx||{};
  const now=net.serverNowSync();
  try{
  if(ev){ const m=Math.max(1,Math.min(1440,num("adEvMin")||10)); await net.setConfig({event:{type:ev,until:now+m*60000,by:S.nick}}); adSay(EVENTS[ev]+" started for "+m+" min!"); await net.announceMsg(S.nick,"🎉 "+EVENTS[ev]+" has started! ("+EV_TXT[ev]+") for "+m+" minutes!").catch(()=>{}); return openAdminSoon(); }
  switch(a){
    case "find": { const v=$("adTarget").value.trim(); if(!v||v.toLowerCase()===S.nick.toLowerCase()){ AT=null; adSay("Target: you"); return openAdminSoon(); }
      const p=await net.findByNick(v); if(!p){ adSay("No player called "+v); return; } AT={id:p.id,nick:p.nick}; adSay("Target: "+p.nick+(isOnline(p)?" (online)":" (offline, gets it next login)")); return openAdminSoon(); }
    case "money+": { const n=num("adMoney"); if(!(n>0)) return adSay("Type an amount."); return toTarget({type:"money",amount:Math.floor(n)},"Gave "+fmt(n)); }
    case "money-": { const n=num("adMoney"); if(!(n>0)) return adSay("Type an amount."); return toTarget({type:"money",amount:-Math.floor(n)},"Removed "+fmt(n)); }
    case "item+": { const id=+$("adItem").value, q=Math.max(1,Math.floor(num("adQty")||1)); return toTarget({type:"item",itemId:id,amount:q},"Gave "+ITEMS[id].name+" x"+q); }
    case "item-": { const id=+$("adItem").value, q=Math.max(1,Math.floor(num("adQty")||1)); return toTarget({type:"removeItem",itemId:id,amount:q},"Removed "+ITEMS[id].name+" x"+q); }
    case "reb": { const q=Math.max(1,Math.floor(num("adReb")||1)); return toTarget({type:"rebirths",amount:q},"Gave "+q+" rebirths"); }
    case "free": { const q=Math.max(1,Math.floor(num("adFree")||1)); return toTarget({type:"free",amount:q},"Gave "+q+" free spins"); }
    case "kick": if(!AT) return adSay("Pick another player first."); return toTarget({type:"kick",reason:$("adReason").value.trim()},"Kicked");
    case "ban": { if(!AT) return adSay("Pick another player first."); const d=$("adBanDur").value, until=d==="perm"?253402300799000:now+(+d)*3600000;
      await net.setBan(AT.id,until,$("adReason").value.trim()); await net.sendCmd(AT.id,{type:"kick",reason:"You are banned."}).catch(()=>{}); return adSay("Banned "+AT.nick+(d==="perm"?" permanently":" for "+$("adBanDur").selectedOptions[0].text)); }
    case "unban": if(!AT) return adSay("Pick another player first."); await net.removeBan(AT.id); return adSay("Unbanned "+AT.nick);
    case "inspect": return inspect();
    case "inf": S.adminFx.inf=!S.adminFx.inf; save(); renderSpin(); adSay("Infinite spins "+(S.adminFx.inf?"ON":"OFF")); return openAdminSoon();
    case "luck": { const n=num("adLuck"); if(!(n>0)) return adSay("Type a luck number."); S.adminFx.luck=Math.min(1e6,n); save(); renderTop(); adSay("Your luck is now x"+n); return openAdminSoon(); }
    case "luck0": delete S.adminFx.luck; save(); renderTop(); adSay("Luck reset"); return openAdminSoon();
    case "force": { const id=+$("adForce").value;
      if(AT){ await net.sendCmd(AT.id,{type:"force",itemId:id}); return adSay(AT.nick+"'s next spin gives "+ITEMS[id].name); }
      S.adminFx.force=id; save(); adSay("Your next spin gives "+ITEMS[id].name); return openAdminSoon(); }
    case "unlock": G.unlockAll(S); save(); cloudSave(true); adSay("All 50 machines unlocked!"); return;
    case "msg": { const t=$("adMsg").value.trim(); if(!t) return adSay("Type a message."); await net.announceMsg(S.nick,t); $("adMsg").value=""; return adSay("Message sent to everyone!"); }
    case "sl": { const m=num("adSL")||2, mn=Math.max(1,Math.min(1440,num("adSLm")||15)); await net.setConfig({serverLuck:{mult:Math.min(1e6,m),until:now+mn*60000}}); await net.announceMsg(S.nick,"🍀 SERVER LUCK x"+m+" for "+mn+" minutes!").catch(()=>{}); adSay("Server Luck x"+m+" started"); return openAdminSoon(); }
    case "sl0": await net.setConfig({serverLuck:null}); adSay("Server Luck stopped"); return openAdminSoon();
    case "ev0": await net.setConfig({event:null}); adSay("Event stopped"); return openAdminSoon();
    case "maint": await net.setConfig({maintenance:!CFG.maintenance,mMsg:$("adMM").value.trim()}); adSay("Maintenance "+(!CFG.maintenance?"ON":"OFF")); return openAdminSoon();
    case "gift": { const m=Math.floor(num("adGM")||0), f=Math.floor(num("adGF")||0), it=$("adGI").value, q=Math.floor(num("adGQ")||1);
      if(!(m>0)&&!(f>0)&&it==="") return adSay("Choose money, free spins or an item.");
      await net.setConfig({gift:{id:"g"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),money:m,free:f,itemId:it===""?null:+it,qty:q,until:now+180000}});
      await net.announceMsg(S.nick,"🎁 Gift for everyone online! Check your inventory.").catch(()=>{}); return adSay("Gift sent!"); }
  }
  }catch(err){ adSay("Failed: "+(err.code||err.message||err)); }
});
function openAdminSoon(){ setTimeout(()=>{ if(!$("adminOvl").hidden) openAdmin(); },150); }
async function inspect(){
  const id=AT?AT.id:net.myUid(), out=$("adInspect"); out.innerHTML='<span class="muted">Loading…</span>';
  const s=AT?await net.readSave(id).catch(()=>null):S, ban=await net.getBan(id).catch(()=>null);
  if(!s){ out.innerHTML='<span class="muted">No save found (or no permission).</span>'; return; }
  const best=s.stats.bestId>=0&&ITEMS[s.stats.bestId]?ITEMS[s.stats.bestId]:null;
  const inv=Object.entries(s.inv||{}).map(([k,e])=>({it:ITEMS[+k],q:e.q})).filter(x=>x.it).sort((a,b)=>b.it.t-a.it.t||b.it.price-a.it.price);
  let val=0; inv.forEach(x=>val+=x.it.price*x.q);
  out.innerHTML=`<div class="kv" style="margin:6px 0 10px">${[["Nick",esc(s.nick)],["Money",fmt(s.money)],["Inventory value",fmt(val)],["Free spins",s.free],["Spins",s.stats.spins.toLocaleString("en-US")],["Rebirths",s.rebirths],["Machines",s.unlocked.length+"/50"],["Rarest",best?`<span class="tname t${best.t}">${esc(best.name)}</span>`:"None"],["Ban",banActive(ban)?"BANNED":"No"]].map(([k,v])=>`<div><small>${k}</small><b style="font-size:16px">${v}</b></div>`).join("")}</div>
    ${inv.slice(0,60).map(x=>`<div class="oitem t${x.it.t}">${art(x.it)}<span><span class="tname">${esc(x.it.name)}</span> x${x.q}</span><span class="v">${fmt(x.it.price*x.q)}</span></div>`).join("")||'<span class="muted">Empty inventory.</span>'}`;
}

/* ================= CRAFTER ================= */
let craftA=null, craftB=null, crafting=false;
function renderCrafter(){
  const el=$("crafterBody"); if(!el) return;
  if(!S.crafter){
    const pct=Math.min(100,S.money/G.CRAFTER_UNLOCK*100);
    el.innerHTML=`<div class="panel craftlock"><div class="anvil">${anvilSVG()}</div>
      <h2>The Crafter is locked</h2><p class="muted">Combine 2 items of the same rarity to get 1 item of the next rarity up. It's the only real way to get <span class="tname t10">EDE!!!!</span> and <span class="tname t11">Holy</span>.</p>
      <p>Unlock it once for <b>${fmt(G.CRAFTER_UNLOCK)}</b> (you have ${fmt(S.money)})</p>
      <div class="bar-track" style="max-width:420px;margin:0 auto 14px"><div class="bar-fill" style="width:${pct}%"></div></div>
      <button class="btn acc" id="crUnlock" ${S.money<G.CRAFTER_UNLOCK?"disabled":""}>Unlock Crafter for ${fmt(G.CRAFTER_UNLOCK)}</button></div>`;
    return;
  }
  // clean up slots if items are gone
  const have=(id,n)=>S.inv[String(id)]&&!S.inv[String(id)].lock&&S.inv[String(id)].q>=n;
  if(craftA!=null&&!have(craftA,craftA===craftB?2:1)) craftA=null;
  if(craftB!=null&&!have(craftB,craftA===craftB?2:1)) craftB=null;
  const A=craftA!=null?ITEMS[craftA]:null, B=craftB!=null?ITEMS[craftB]:null, tier=A?A.t:B?B.t:null;
  const slot=(it,k)=>`<button class="cslot ${it?"t"+it.t:""}" data-cslot="${k}" aria-label="Slot ${k}">${it?art(it)+`<span class="tname">${esc(it.name)}</span>`:'<span class="muted">Pick an item</span>'}</button>`;
  const next=tier!=null?TIERS[tier+1]:null;
  const ready=A&&B&&S.money>=G.CRAFT_COST;
  const rows=Object.entries(S.inv).map(([k,e])=>({it:ITEMS[+k],e})).filter(x=>x.it&&G.craftable(x.it)&&!x.e.lock).sort((a,b)=>b.it.t-a.it.t||b.it.price-a.it.price);
  el.innerHTML=`<div class="craftgrid">
    <div class="panel"><div class="cbench" id="cBench">${slot(A,"A")}<span class="cplus">+</span>${slot(B,"B")}<span class="cplus">=</span>
      <div class="cslot cres ${next?"t"+(tier+1):""}" id="cRes">${next?`<span style="font-size:42px">?</span><span class="tname">1 random ${next.n}</span>`:'<span class="muted">?</span>'}</div></div>
      <p style="text-align:center;margin:14px 0 6px">${next?`2 × <span class="tname t${tier}">${TIERS[tier].n}</span> + ${fmt(G.CRAFT_COST)} → 1 × <span class="tname t${tier+1}">${next.n}</span>`:"Pick 2 items of the same rarity."}</p>
      <p class="muted" style="text-align:center;font-size:13px;margin:0 0 12px">Small chance of a special item you can only get here! Locked items can't be crafted.</p>
      <button class="btn acc" id="crGo" style="width:100%;font-size:18px" ${ready&&!crafting?"":"disabled"}>⚒️ CRAFT for ${fmt(G.CRAFT_COST)}</button>
      <p class="muted" style="text-align:center;font-size:13px;margin:10px 0 0">Crafts so far: ${(S.stats.crafts||0).toLocaleString("en-US")}</p></div>
    <div class="panel"><h3 style="margin-bottom:8px">Your items</h3>
      <div class="pick" style="max-height:440px">${rows.length?rows.map(({it,e})=>{
        const used=(craftA===it.id?1:0)+(craftB===it.id?1:0), left=e.q-used, off=(tier!=null&&it.t!==tier)||left<=0||(A&&B);
        return `<div class="oitem t${it.t}">${art(it)}<span><span class="tname">${esc(it.name)}</span> x${left}</span><span class="v">${TIERS[it.t].n}</span><button class="btn sm" data-cuse="${it.id}" ${off?"disabled":""}>Use</button></div>`}).join(""):'<p class="muted">No items you can craft. Go spin!</p>'}</div></div></div>`;
}
function anvilSVG(){ return `<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M10 20H90C90 34 100 38 112 38V44H74L70 54H82V62H30V54H42L38 44H28C16 44 10 34 10 20Z" fill="#5a5370" stroke="#2a2438" stroke-width="3"/><path d="M14 22H88" stroke="#8d85a6" stroke-width="4"/><path d="M30 62H82V72H30Z" fill="#3a3450"/></svg>`; }
$("crafterBody").addEventListener("click",async e=>{
  const b=e.target.closest("button"); if(!b||crafting) return;
  if(b.id==="crUnlock"){ const r=G.unlockCrafter(S); if(r.ok){ sfx("win",7); confetti(200,["#b14dff","#ffc53d","#fff"]); toast("<b>⚒️ Crafter unlocked!</b>"); save(); cloudSave(true); renderTop(); renderCrafter(); } return; }
  if(b.dataset.cuse){ const id=+b.dataset.cuse; if(craftA==null) craftA=id; else if(craftB==null) craftB=id; sfx("click"); renderCrafter(); return; }
  if(b.dataset.cslot){ if(b.dataset.cslot==="A") craftA=null; else craftB=null; renderCrafter(); return; }
  if(b.id==="crGo"){
    if(craftA==null||craftB==null) return;
    crafting=true; b.disabled=true; $("cBench").classList.add("forging"); sfx("tick");
    const iv=setInterval(()=>sfx("tick"),120);
    await new Promise(r=>setTimeout(r,S.settings.reduce?100:1400));
    clearInterval(iv); $("cBench").classList.remove("forging");
    const r=G.craft(S,craftA,craftB,Date.now()); crafting=false; if(r&&r.ok) gainXp(5);
    if(!r.ok){ toast(r.reason==="money"?"You need "+fmt(G.CRAFT_COST)+" to craft.":"Those items can't be crafted together."); renderCrafter(); return; }
    craftA=craftB=null;
    const it=r.item;
    if(it.t>=4 && !SAFE) net.announce({nick:S.nick, itemId:it.id, tier:it.t, odds:"Crafted", machine:"the Crafter", value:it.price}).catch(()=>{});
    G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); G.checkCollection(S);
    save(); cloudSave(true); publishNow(); renderTop(); renderCrafter();
    if(it.t>=6 && !S.settings.antiStop) showReveal(it,null,{oddsText:"Crafted",where:"the Crafter"});
    else { sfx("win",it.t); confetti(120,[TIERS[it.t].c,"#fff"]); toast(`<b>⚒️ Crafted: ${esc(it.name)}</b> (${TIERS[it.t].n})`,it.t); }
  }
});

/* ================= CO-OWNER PANEL ================= */
let coWait=null, coUnsub=null, coTimer=0;
$("coBtn").addEventListener("click",()=>{ if(amCo()) openCo(); });
function openCo(){
  $("coBox").innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="color:#7fe7ff">🛡️ Co-Owner Panel</h2><button class="btn sm" id="coClose">Close</button></div>
  <p class="muted" style="margin:6px 0 0">Global messages go out right away. Events and Server Luck need an owner to say yes within 5 seconds.</p>
  <div class="agrid">
    <div class="abox"><h3>📢 Global message</h3><div class="arow"><input type="text" id="coMsg" placeholder="Message to everyone" maxlength="200"><button class="btn sm blue" id="coSend">Send</button></div></div>
    <div class="abox"><h3>🎉 Ask for an event</h3>
      <div class="arow"><select id="coEv" aria-label="Event">${Object.entries(EVENTS).map(([k,n])=>`<option value="${k}">${n}</option>`).join("")}</select></div>
      <div class="arow"><input type="text" inputmode="numeric" id="coEvMin" value="10" placeholder="Minutes" aria-label="Minutes"><button class="btn sm acc" id="coAskEv">Ask owners</button></div></div>
    <div class="abox"><h3>🍀 Ask for Server Luck</h3>
      <div class="arow"><select id="coMult" aria-label="Luck">${[2,3,5,10,25,50,100].map(x=>`<option value="${x}">x${x}</option>`).join("")}</select><input type="text" inputmode="numeric" id="coLuckMin" value="15" placeholder="Minutes" aria-label="Minutes"><button class="btn sm acc" id="coAskLuck">Ask owners</button></div></div>
  </div>
  <div class="tstatus" id="coStatus"></div>`;
  $("coOvl").hidden=false;
}
function coSay(html){ const el=$("coStatus"); if(el) el.innerHTML=html; }
async function coAsk(req){
  if(coWait) return coSay("Wait for the last request first.");
  let id; try{ id=await net.sendRequest({...req,nick:S.nick}); }catch(e){ return coSay('<span style="color:var(--bad)">Couldn\'t send the request.</span>'); }
  coWait=id; let left=5;
  const what=req.kind==="event"?EVENTS[req.type]:"SERVER LUCK x"+req.mult;
  const tick=()=>coSay(`⏳ Asking the owners for <b>${esc(what)}</b> (${req.minutes} min)… <b>${left}</b>`);
  tick(); clearInterval(coTimer); coTimer=setInterval(()=>{ left--; if(left>0) tick(); else finish("declined",null); },1000);
  const finish=(st,by)=>{ clearInterval(coTimer); if(coUnsub) coUnsub(); coUnsub=null; coWait=null;
    if(st==="accepted"){ coSay(`<span style="color:var(--good)">✅ ${esc(by||"An owner")} accepted! ${esc(what)} is starting.</span>`); sfx("win",5); }
    else { coSay(`<span style="color:var(--bad)">❌ Request declined${by?" by "+esc(by):" (no answer in 5 seconds)"}.</span>`); sfx("bad"); } };
  coUnsub=net.watchRequest(id,r=>{ if(r && r.status!=="pending") finish(r.status,r.by); });
}
$("coBox").addEventListener("click",async e=>{
  const b=e.target.closest("button"); if(!b||!amCo()) return;
  if(b.id==="coClose"){ $("coOvl").hidden=true; return; }
  if(b.id==="coSend"){ const t=$("coMsg").value.trim(); if(!t) return coSay("Type a message."); try{ await net.announceMsg(S.nick,t); $("coMsg").value=""; coSay('<span style="color:var(--good)">Message sent to everyone!</span>'); }catch(err){ coSay('<span style="color:var(--bad)">Couldn\'t send.</span>'); } return; }
  if(b.id==="coAskEv"){ const m=Math.max(1,Math.min(1440,parseInt($("coEvMin").value)||10)); return coAsk({kind:"event",type:$("coEv").value,minutes:m}); }
  if(b.id==="coAskLuck"){ const m=Math.max(1,Math.min(1440,parseInt($("coLuckMin").value)||15)); return coAsk({kind:"luck",mult:+$("coMult").value,minutes:m}); }
});
/* owners: answer co-owner requests */
let reqOn=false, reqShown=null, reqTimer=0;
function startRequests(){ if(reqOn) return; reqOn=true; net.watchRequests(onRequests); }
function onRequests(list){
  const now=net.serverNowSync();
  const live=list.filter(r=>r.status==="pending" && now-(r.at||now)<5500);
  if(reqShown && !live.some(r=>r.id===reqShown)) hideReq();
  if(!reqShown && live.length) showReq(live[0]);
}
function showReq(r){
  reqShown=r.id; const box=$("coReq");
  const what=r.kind==="event"?(EVENTS[r.type]||"an event"):"SERVER LUCK x"+(+r.mult||1);
  box.innerHTML=`<div style="font-size:17px"><b>${esc(r.nick||"?")}</b>${CTAG} wants to make <b>${esc(what)}</b> for <b>${+r.minutes||0} minutes</b>. Would you accept?</div>
    <div class="bar-track" style="margin:10px 0"><div class="bar-fill" id="reqBar" style="width:100%"></div></div>
    <div style="display:flex;gap:8px"><button class="btn green" id="reqYes" style="flex:1">Yes</button><button class="btn red" id="reqNo" style="flex:1">No</button></div>`;
  box.hidden=false; sfx("win",4);
  const t0=r.at||net.serverNowSync();
  clearInterval(reqTimer); reqTimer=setInterval(()=>{ const left=5000-(net.serverNowSync()-t0); if(left<=0){ hideReq(); net.answerRequest(r.id,"declined",null).catch(()=>{}); return; } const bar=$("reqBar"); if(bar) bar.style.width=(left/50)+"%"; },100);
  $("reqNo").onclick=()=>{ hideReq(); net.answerRequest(r.id,"declined",S.nick).catch(()=>{}); };
  $("reqYes").onclick=async()=>{ hideReq();
    const ok=await net.answerRequest(r.id,"accepted",S.nick).catch(()=>false); if(!ok) return toast("Too late, the request already ended.");
    const m=Math.max(1,Math.min(1440,+r.minutes||10)), until=net.serverNowSync()+m*60000;
    try{
      if(r.kind==="event"&&EVENTS[r.type]){ await net.setConfig({event:{type:r.type,until,by:r.nick}}); await net.announceMsg(S.nick,"🎉 "+EVENTS[r.type]+" started by "+r.nick+" (CO-OWNER) for "+m+" minutes!").catch(()=>{}); }
      else if(r.kind==="luck"){ const x=Math.max(2,Math.min(100,+r.mult||2)); await net.setConfig({serverLuck:{mult:x,until}}); await net.announceMsg(S.nick,"🍀 SERVER LUCK x"+x+" started by "+r.nick+" (CO-OWNER) for "+m+" minutes!").catch(()=>{}); }
      toast("Accepted!");
    }catch(e){ toast("Failed: "+esc(e.code||e.message)); }
  };
}
function hideReq(){ $("coReq").hidden=true; reqShown=null; clearInterval(reqTimer); }

/* ================= PROFILE PICTURE + BANNER ================= */
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-rmpic]"); if(!b||!amOwner()) return;
  b.disabled=true; await net.sendCmd(b.dataset.rmpic,{type:"removePfp"}).catch(()=>{}); picCache.delete(b.dataset.rmpic); toast("Picture removed."); closeModal();
});
function shrinkImage(file,w,h,q){
  return new Promise((res,rej)=>{
    if(!file||!/^image\//.test(file.type)) return rej(new Error("Please choose a picture file."));
    if(file.size>15*1024*1024) return rej(new Error("That picture is too big (max 15 MB)."));
    const url=URL.createObjectURL(file), img=new Image();
    img.onload=()=>{ const c=document.createElement("canvas"); c.width=w; c.height=h; const x=c.getContext("2d");
      const s=Math.max(w/img.width,h/img.height), dw=img.width*s, dh=img.height*s; x.fillStyle="#120a22"; x.fillRect(0,0,w,h); x.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
      URL.revokeObjectURL(url); let qq=q, d=c.toDataURL("image/jpeg",qq); while(d.length>(w===h?38000:140000)&&qq>0.3){ qq-=0.1; d=c.toDataURL("image/jpeg",qq); } res(d); };
    img.onerror=()=>{ URL.revokeObjectURL(url); rej(new Error("Couldn't read that picture.")); };
    img.src=url;
  });
}
async function uploadPic(kind,file){
  const msg=$("picMsg");
  if(!net.rtdbOk()){ msg.textContent="Pictures need Realtime Database. Ask the owner to set it up."; return; }
  msg.textContent="Uploading…";
  try{ const d=kind==="pfp"?await shrinkImage(file,128,128,0.85):await shrinkImage(file,640,160,0.75);
    const ok=await within(net.setPic(kind,d).then(()=>true),10000,false);
    if(!ok) throw new Error("Upload failed. Try again.");
    const c=picCache.get(net.myUid())||{v:{},t:Date.now()}; c.v={...c.v,[kind]:d}; c.t=Date.now(); picCache.set(net.myUid(),c);
    msg.textContent=(kind==="pfp"?"Profile picture":"Banner")+" saved! Remember the rules: no rude pictures."; renderTop(); renderProfile();
  }catch(err){ msg.textContent=err.message||"Upload failed."; }
}
["pfp","banner"].forEach(kind=>{
  const inp=$(kind==="pfp"?"pfpFile":"bannerFile"), zone=$(kind==="pfp"?"pfpDrop":"bannerDrop");
  inp.addEventListener("change",()=>{ if(inp.files[0]) uploadPic(kind,inp.files[0]); inp.value=""; });
  zone.addEventListener("dragover",e=>{ e.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave",()=>zone.classList.remove("over"));
  zone.addEventListener("drop",e=>{ e.preventDefault(); zone.classList.remove("over"); const f=e.dataTransfer.files[0]; if(f) uploadPic(kind,f); });
});
$("picReset").addEventListener("click",async()=>{ if(!net.rtdbOk()) return; await net.setPic("pfp",null).catch(()=>{}); await net.setPic("banner",null).catch(()=>{}); picCache.delete(net.myUid()); $("picMsg").textContent="Pictures removed."; renderTop(); renderProfile(); });

/* ================= GLOBAL CHAT ================= */
let chatUnsub=null, chatMsgs=null, lastChatSend=0;
const BAD=["fuck","shit","bitch","dick","pussy","cunt","nigger","nigga","faggot","retard","whore","slut","kys","fitta","kuk","hora","jävla","javla","helvete","bög"];
// Long bad words are blocked anywhere in a nickname. Short ones (like "kys" or "kuk") only when they are a whole part,
// so normal names like "LuckyStar" are allowed.
function badNick(n){
  const norm=t=>t.toLowerCase().replace(/0/g,"o").replace(/1/g,"i").replace(/3/g,"e").replace(/4/g,"a").replace(/5/g,"s");
  const x=norm(n).replace(/_/g,""), parts=norm(n).split(/[_]+/).concat(n.split(/(?=[A-Z])/).map(norm));
  return BAD.some(w=> w.length>=5 ? x.includes(w) : parts.includes(w) || x===w); }
function cleanText(t){ let x=t; for(const w of BAD){ x=x.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi"),"*".repeat(w.length)); } return x; }
const LINK=/(https?:|www\.|\.(com|net|org|se|io|gg|xyz|ru)\b|discord\.gg)/i;
function chatMuted(){ const m=(CFG.muted||{})[net.myUid()]; return m&&m>net.serverNowSync()?m:0; }
function renderChat(){
  if(!net.rtdbOk()){ $("chatList").innerHTML='<div class="empty">Chat isn\'t set up yet. The owner needs to turn on Realtime Database.</div>'; return; }
  if(!chatUnsub){ $("chatList").innerHTML='<div class="empty">Connecting to chat…</div>'; chatUnsub=net.watchChat(list=>{ chatMsgs=list; drawChat(); }); net.pruneChat().catch(()=>{}); }
  else drawChat();
  updChatBtn();
}
function drawChat(){
  const el=$("chatList"); if(!el) return;
  if(chatMsgs===null){ el.innerHTML='<div class="empty">Couldn\'t connect to chat. Try again later.</div>'; return; }
  const hidden=new Set(CFG.chatHidden||[]), muted=CFG.muted||{}, now=net.serverNowSync();
  const list=chatMsgs.filter(m=>!hidden.has(m.id) && !(muted[m.uid]>now) && typeof m.text==="string");
  const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<60;
  list.forEach(m=>{ if(!picCache.has(m.uid)) loadPics(m.uid).then(()=>{ if(view==="chat") drawChatSoon(); }); });
  el.innerHTML=list.length?list.map(m=>{ const mine=m.uid===net.myUid();
    return `<div class="cmsg ${mine?"me":""}">${pfpHTML(m.uid,0,34)}<div class="cb"><div class="ch"><button class="nk" data-profile="${esc(m.uid)}">${esc(m.nick||"?")}</button>${tagFor(m.nick)}<span class="muted">${m.ts?new Date(m.ts).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):""}</span>
      <span class="cact">${mine?"":`<button class="cbtn" title="Report" data-report="${esc(m.uid)}" data-rnick="${esc(m.nick||"")}" data-rtext="${esc(m.text)}">⚑</button>`}${amOwner()?`<button class="cbtn" title="Delete message" data-chide="${esc(m.id)}">🗑</button>${mine?"":`<button class="cbtn" title="Mute 10 minutes" data-cmute="${esc(m.uid)}" data-n="${esc(m.nick||"")}">🔇</button>`}`:""}</span></div>
      <div class="ct">${esc(cleanText(m.text))}</div></div></div>`; }).join(""):'<div class="empty">No messages yet. Say hi! 👋</div>';
  if(atBottom||el.dataset.first!=="1"){ el.scrollTop=el.scrollHeight; el.dataset.first="1"; }
}
let drawT=0; function drawChatSoon(){ clearTimeout(drawT); drawT=setTimeout(drawChat,200); }
function updChatBtn(){
  const b=$("chatSend"); if(!b) return; const left=Math.ceil((5000-(Date.now()-lastChatSend))/1000), m=chatMuted();
  b.disabled=left>0||!!m; b.textContent=m?"Muted":left>0?"Wait "+left+"s":"Send";
  $("chatNote").textContent=m?"You are muted until "+new Date(m).toLocaleTimeString()+".":"Be kind. Never share your real name, address, school or passwords.";
}
setInterval(()=>{ if(view==="chat") updChatBtn(); },500);
async function sendChatMsg(){
  const inp=$("chatIn"); let t=inp.value.replace(/\s+/g," ").trim().slice(0,150);
  if(!t) return; if(chatMuted()) return toast("You are muted.");
  if(Date.now()-lastChatSend<5000) return;
  if(LINK.test(t)) return toast("Links aren't allowed in chat.");
  t=cleanText(t); lastChatSend=Date.now(); updChatBtn(); inp.value="";
  const ok=await within(net.sendChat(S.nick,t).then(()=>true),8000,false);
  if(!ok){ toast("Message not sent. Slow down or try again."); }
}
$("chatSend").addEventListener("click",sendChatMsg);
$("chatIn").addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); sendChatMsg(); } });
$("chatList").addEventListener("click",async e=>{
  const h=e.target.closest("[data-chide]"), mu=e.target.closest("[data-cmute]");
  if(h&&amOwner()){ const list=(CFG.chatHidden||[]).concat(h.dataset.chide).slice(-150); await net.setConfig({chatHidden:list}).catch(()=>toast("Couldn't delete.")); toast("Message deleted."); }
  if(mu&&amOwner()){ const m={...(CFG.muted||{})}; m[mu.dataset.cmute]=net.serverNowSync()+600000; await net.setConfig({muted:m}).catch(()=>toast("Couldn't mute.")); toast(esc(mu.dataset.n)+" is muted for 10 minutes."); }
});

/* ================= SPIN PETS ================= */
let petBusy=false, petAuto=false;
// one pet spin (fast = shorter animation, used by Auto Spin). Returns the pet, or null if it couldn't spin.
async function petSpinOnce(fast){
  if(petBusy) return null;
  petBusy=true; const b=$("petSpin"); if(b) b.disabled=true; const st=$("petStage"); const all=G.PETS;
  const iv=setInterval(()=>{ if(st) st.innerHTML=petCard(all[Math.floor(Math.random()*Math.min(all.length,20))]); sfx("tick"); },80);
  await new Promise(r=>setTimeout(r,S.settings.reduce?80:fast?350:900)); clearInterval(iv);
  const r=G.spinPet(S,Date.now()); petBusy=false; if(r.ok) gainXp(3);
  if(!r.ok){ toast("You need "+fmt(G.PET_SPIN)+" to spin a pet."); if(view==="pets") renderPets(); return null; }
  S.lastPet=r.pet.id; sfx("win",r.pet.t);
  if(r.pet.t>=(fast?6:4)){ confetti(fast?60:140,[TIERS[r.pet.t].c,"#fff"]); toast(`<b>🐾 ${TIERS[r.pet.t].n} pet!</b> ${esc(r.pet.name)} ${r.pet.icon}`,r.pet.t); }
  G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`));
  save(); renderTop(); if(view==="pets") renderPets();
  return r.pet;
}
let petRun=0;
async function startPetAuto(){
  petAuto=true; const me=++petRun; renderPets();
  while(petAuto && me===petRun){
    if(view!=="pets") return stopPetAuto("");
    if(S.money<G.PET_SPIN) return stopPetAuto("Pet Auto Spin stopped: you need "+fmt(G.PET_SPIN)+" for the next spin.");
    while(petBusy) await new Promise(r=>setTimeout(r,100));
    if(!petAuto || me!==petRun) return;
    const pet=await petSpinOnce(true);
    if(!pet) return stopPetAuto("");
    const stop=S.settings.petStop??6;
    if(pet.t>=stop && !S.settings.antiStop) return stopPetAuto(`<b>Pet Auto Spin stopped:</b> you got a ${TIERS[pet.t].n} pet! ${pet.icon}`);
    await new Promise(r=>setTimeout(r,250));
  }
}
function stopPetAuto(msg){ petAuto=false; if(msg) toast(msg); if(view==="pets") renderPets(); }
function petCard(p,extra){ return `<div class="pet t${p.t}"><div class="pic">${p.icon}</div><div class="pn tname">${esc(p.name)}</div><div class="muted" style="font-size:13px">${TIERS[p.t].n}</div><div class="pb">🍀 x${p.luck} · 💰 x${p.money}</div>${extra||""}</div>`; }
function renderPets(){
  const el=$("petsBody"); if(!el) return;
  if(!S.petsOn){
    el.innerHTML=`<div class="panel craftlock"><div style="font-size:80px">🐾</div><h2>Spin Pets is locked</h2><p class="muted">Spin for pets of every rarity. Equip up to ${G.PET_SLOTS} pets for extra <b>luck</b> and <b>money</b>. Rarer pets give much bigger bonuses!</p>
      <p>Unlock once for <b>${fmt(G.PET_UNLOCK)}</b> (you have ${fmt(S.money)})</p>
      <div class="bar-track" style="max-width:420px;margin:0 auto 14px"><div class="bar-fill" style="width:${Math.min(100,S.money/G.PET_UNLOCK*100)}%"></div></div>
      <button class="btn acc" id="petUnlock" ${S.money<G.PET_UNLOCK?"disabled":""}>Unlock Spin Pets for ${fmt(G.PET_UNLOCK)}</button></div>`; return;
  }
  const eq=S.equip||[], own=Object.entries(S.pets||{}).map(([k,q])=>({p:G.PETS[+k],q})).filter(x=>x.p).sort((a,b)=>b.p.t-a.p.t);
  const d=G.petDist(S,Date.now());
  el.innerHTML=`<div class="craftgrid">
    <div class="panel"><div class="petstage" id="petStage">${S.lastPet!=null&&G.PETS[S.lastPet]?petCard(G.PETS[S.lastPet]):'<div class="muted">Spin to get a pet!</div>'}</div>
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn acc" id="petSpin" style="flex:2;font-size:18px" ${S.money<G.PET_SPIN||petBusy||petAuto?"disabled":""}>🐾 SPIN PET · ${fmt(G.PET_SPIN)}</button>
        <button class="btn ${petAuto?"red":"blue"}" id="petAutoBtn" style="flex:1">${petAuto?"⏹ Stop Auto":"🔄 Auto Spin"}</button></div>
      <div class="set" style="border-bottom:0;padding-bottom:0"><label for="petStop">Auto Spin stops when I get</label><select id="petStop">${TIERS.map((_,t)=>t).slice(4).filter(t=>t<=G.maxRollTier()).map(t=>`<option value="${t}" ${(S.settings.petStop??6)===t?"selected":""}>${TIERS[t].n} or better</option>`).join("")}<option value="99" ${S.settings.petStop===99?"selected":""}>Never (only when out of money)</option></select></div>
      <h3 style="margin:16px 0 8px">Equipped (${eq.length}/${G.PET_SLOTS}) · total 🍀 x${+G.petLuck(S).toPrecision(4)} luck · 💰 x${+G.petMoney(S).toPrecision(4)} money</h3>
      <div class="petgrid">${eq.map(id=>petCard(G.PETS[id],`<button class="btn sm" data-unequip="${id}">Unequip</button>`)).join("")||'<p class="muted">No pets equipped.</p>'}</div>
      <details style="margin-top:12px"><summary class="muted">Pet odds (with your luck)</summary>${d.slice(0,G.maxRollTier()+1).map((p,t)=>`<div class="mrow t${t}"><span class="tname">${TIERS[t].n}</span><b>${oneIn(p)}</b></div>`).join("")}</details></div>
    <div class="panel"><h3 style="margin-bottom:8px">Your pets</h3>
      <div class="petgrid">${own.length?own.map(({p,q})=>{ const used=eq.filter(x=>x===p.id).length, free=q-used;
        return petCard(p,`<div class="muted" style="font-size:13px">x${q}${used?` (${used} equipped)`:""}</div><div class="pa"><button class="btn sm green" data-equip="${p.id}" ${free<=0||eq.length>=G.PET_SLOTS?"disabled":""}>Equip</button><button class="btn sm" data-psell="${p.id}" ${free<=0?"disabled":""}>Sell ${fmt(p.price)}</button></div>`); }).join(""):'<p class="muted">No pets yet.</p>'}</div>
      ${own.length?'<button class="btn sm red" id="petSellAll" style="margin-top:10px">Sell all unequipped pets</button>':""}</div></div>`;
}
$("petsBody").addEventListener("change",e=>{ if(e.target.id==="petStop"){ S.settings.petStop=+e.target.value; save(); } });
$("petsBody").addEventListener("click",async e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(b.id==="petAutoBtn"){ petAuto ? stopPetAuto("") : startPetAuto(); return; }   // works even mid-spin
  if(petBusy) return;
  if(b.id==="petUnlock"){ if(G.unlockPets(S).ok){ sfx("win",7); confetti(200,["#2bd96b","#ffc53d","#fff"]); toast("<b>🐾 Spin Pets unlocked!</b>"); save(); cloudSave(true); renderTop(); renderPets(); } return; }
  if(b.id==="petSpin"){ await petSpinOnce(false); return; }
  if(b.dataset.equip){ G.equipPet(S,+b.dataset.equip); sfx("click"); save(); renderTop(); renderPets(); return; }
  if(b.dataset.unequip){ G.unequipPet(S,+b.dataset.unequip); sfx("click"); save(); renderTop(); renderPets(); return; }
  if(b.dataset.psell){ const g=G.sellPet(S,+b.dataset.psell,1); if(g){ sfx("sell"); toast("Sold for "+fmt(g)); } save(); renderTop(); renderPets(); return; }
  if(b.id==="petSellAll"){ let g=0; for(const k of Object.keys(S.pets||{})) g+=G.sellPet(S,+k,1e9); if(g){ sfx("sell"); toast("Sold pets for <b>"+fmt(g)+"</b>"); } save(); renderTop(); renderPets(); }
});

/* ================= RULES ================= */
// Raise RULES_VERSION when the rules change, so everyone has to agree again.
const RULES_VERSION=1;
const RULES=[
  ["No hacking or cheating","Don't change the game's code, use scripts or auto-clickers, or use bugs to get money or items. Tell an owner if you find a bug."],
  ["Play respectfully","Be kind to everyone in trades, friend requests and messages. No bullying."],
  ["No bad nicknames","No rude, mean or inappropriate names, and don't pretend to be an owner."],
  ["No scamming","Don't trick people in trades. Only trade what you promised."],
  ["Don't spam reports","Only report players who really broke a rule. Fake reports can get you banned."],
  ["Don't spam invites","Don't keep sending trade invites or friend requests to someone who said no."],
  ["Keep personal info private","Never share your real name, address, school, passwords or phone number with anyone."],
  ["Listen to the owners","The owners (AbtinOwner, AbtinOwner_2 and AbtinOwner_3) decide about kicks and bans."]
];
const rulesHTML=()=>RULES.map(([t,d])=>`<li><div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join("");
function renderRules(){ $("rulesList").innerHTML=rulesHTML(); }
function checkRules(){
  if(!S || (S.rulesOk||0)>=RULES_VERSION) return;
  if(CG){ S.rulesOk=RULES_VERSION; save(); return; }   // CrazyGames: straight into the game, rules are in the Rules tab
  $("rulesList2").innerHTML=rulesHTML(); $("agreeChk").checked=false; $("agreeBox").classList.remove("agreed"); $("rulesPlay").disabled=true;
  $("rulesOvl").hidden=false;
}
$("agreeChk").addEventListener("change",e=>{ $("rulesPlay").disabled=!e.target.checked; $("agreeBox").classList.toggle("agreed",e.target.checked); });
$("rulesPlay").addEventListener("click",()=>{ if(!$("agreeChk").checked) return; S.rulesOk=RULES_VERSION; save(); cloudSave(true); $("rulesOvl").hidden=true; sfx("win",3); toast("<b>Thanks!</b> Have fun and good luck! 🍀"); });

/* ================= REPORT SYSTEM ================= */
const REASONS=["Cheating or hacking","Bad nickname","Rude in trades","Rude in chat","Bad profile picture","Scamming","Other"];
let reportFor=null;
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-report]"); if(!b) return;
  reportFor={id:b.dataset.report,nick:b.dataset.rnick};
  const last=(S.reportedAt||{})[reportFor.id]||0, wait=3600000-(Date.now()-last);
  if(wait>0){ openModal(`<h2>Already reported</h2><p>You reported ${esc(reportFor.nick)} recently. You can report them again in ${Math.ceil(wait/60000)} minutes.</p><button class="btn" data-close>OK</button>`); return; }
  openModal(`<h2 style="margin-bottom:6px">Report ${esc(reportFor.nick)}</h2><p class="muted" style="margin-top:0">Only the owners can see reports. ${esc(reportFor.nick)} won't know who reported them.</p>
    <label for="repReason" class="muted" style="font-size:14px">Reason</label>
    <select id="repReason" style="width:100%;margin:4px 0 10px">${REASONS.map(r=>`<option>${r}</option>`).join("")}</select>
    <label for="repText" class="muted" style="font-size:14px">What happened? (optional)</label>
    <textarea id="repText" maxlength="300" style="min-height:80px;margin-top:4px;font:15px/1.4 'Nunito Sans',sans-serif" placeholder="Tell the owners what happened">${b.dataset.rtext?esc(('Chat message: "'+b.dataset.rtext+'"').slice(0,300)):""}</textarea>
    <p class="muted" id="repMsg" style="font-size:14px;min-height:1.5em;margin:6px 0"></p>
    <div style="display:flex;gap:8px"><button class="btn" data-close>Cancel</button><button class="btn red" id="repSend">Send report</button></div>`);
});
document.addEventListener("click",async e=>{
  if(e.target.id!=="repSend"||!reportFor) return;
  e.target.disabled=true; $("repMsg").textContent="Sending…";
  try{
    await net.sendReport(reportFor.id,{fromNick:S.nick,targetNick:reportFor.nick,reason:$("repReason").value,text:$("repText").value.trim().slice(0,300)});
    S.reportedAt=S.reportedAt||{}; S.reportedAt[reportFor.id]=Date.now(); save();
    closeModal(); toast("Report sent. Thanks for helping keep the game fair!");
  }catch(err){ e.target.disabled=false; $("repMsg").textContent=err.code==="permission-denied"?"You already reported this player in the last hour.":"Couldn't send. Try again."; }
});
let reports=[], reportsOn=false;
function startReports(){
  if(reportsOn) return; reportsOn=true;
  net.watchReports(list=>{ reports=list; const n=list.length; $("rCount").textContent=n; $("rCount").hidden=!n; if(!$("reportOvl").hidden) renderReports(); });
}
$("reportBtn").addEventListener("click",()=>{ if(amOwner()){ renderReports(); $("reportOvl").hidden=false; } });
function renderReports(){
  const counts={}; reports.forEach(r=>counts[r.target]=(counts[r.target]||0)+1);
  $("reportBox").innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="color:#ff8a96">🚩 Report Tab <span class="muted" style="font-size:18px">${reports.length} open</span></h2><button class="btn sm" id="rClose">Close</button></div>
    <div class="arow" style="margin-top:10px"><select id="rBanDur" aria-label="Ban length" style="flex:0 1 200px"><option value="1">Ban: 1 hour</option><option value="24" selected>Ban: 1 day</option><option value="168">Ban: 7 days</option><option value="720">Ban: 30 days</option><option value="perm">Ban: permanent</option></select><span class="muted" style="font-size:13px">used by the Ban buttons below</span></div>
    <div class="rlist">${reports.length?reports.map(r=>`<div class="rcard">
      <div class="rh"><b style="font-size:17px">${esc(r.targetNick||"?")}${tagFor(r.targetNick)}</b><span class="rr">${esc(r.reason||"")}</span>${counts[r.target]>1?`<span class="muted" style="font-size:13px">reported by ${counts[r.target]} players</span>`:""}<span class="muted" style="font-size:13px;margin-left:auto">${r.at?new Date(r.at).toLocaleString():""}</span></div>
      <p>${r.text?esc(r.text):'<span class="muted">No message.</span>'}</p>
      <div class="muted" style="font-size:13px;margin-bottom:8px">Reported by ${esc(r.fromNick||"?")}</div>
      <div class="ra"><button class="btn sm" data-profile="${esc(r.target)}">View profile</button><button class="btn sm blue" data-rinspect="${esc(r.target)}" data-n="${esc(r.targetNick||"")}">Inspect</button><button class="btn sm red" data-rkick="${esc(r.target)}">Kick</button><button class="btn sm red" data-rban="${esc(r.target)}" data-n="${esc(r.targetNick||"")}">Ban</button><button class="btn sm green" data-rdismiss="${esc(r.id)}">Dismiss</button></div>
    </div>`).join(""):'<div class="empty">No reports. Everyone is behaving! 😇</div>'}</div>`;
}
$("reportBox").addEventListener("click",async e=>{
  const b=e.target.closest("button"); if(!b||!amOwner()) return;
  if(b.id==="rClose"){ $("reportOvl").hidden=true; return; }
  try{
    if(b.dataset.rdismiss){ b.disabled=true; await net.deleteReport(b.dataset.rdismiss); toast("Report dismissed."); }
    else if(b.dataset.rkick){ b.disabled=true; await net.sendCmd(b.dataset.rkick,{type:"kick",reason:"Kicked after a report."}); toast("Player kicked."); }
    else if(b.dataset.rban){ const d=$("rBanDur").value, until=d==="perm"?253402300799000:net.serverNowSync()+(+d)*3600000;
      b.disabled=true; await net.setBan(b.dataset.rban,until,"Banned after a report."); await net.sendCmd(b.dataset.rban,{type:"kick",reason:"You are banned."}).catch(()=>{});
      const ids=reports.filter(r=>r.target===b.dataset.rban).map(r=>r.id); for(const id of ids) await net.deleteReport(id).catch(()=>{});
      toast("Banned "+esc(b.dataset.n)+(d==="perm"?" permanently.":".")); }
    else if(b.dataset.rinspect){ AT={id:b.dataset.rinspect,nick:b.dataset.n}; $("reportOvl").hidden=true; openAdmin(); setTimeout(()=>inspect(),50); }
  }catch(err){ toast("Failed: "+esc(err.code||err.message||err)); b.disabled=false; }
});

/* ================= UPDATES TAB ================= */
// When you publish a new version: raise GAME_VERSION, add a line at the top of UPDATES, and set the next UPCOMING.
// Report System goes public at 12:00 Stockholm time on Dec 7 (= 11:00 UTC). Owners can use it before that.
const REPORTS_AT=Date.UTC(2026,11,7,11,0,0);
const reportsLive=()=>!!net && net.serverNowSync()>=REPORTS_AT;
const GAME_VERSION_MAX=9;
let GAME_VERSION=8;
const NEW_AT=Date.UTC(2026,11,8,11,0,0);   // 12:00 Stockholm time on Dec 8
// Early access: these nicknames get new updates before release time (like owners, but without admin powers)
const EARLY_ACCESS=["edith"];
const earlyAccess=()=>!!S && EARLY_ACCESS.includes(String(S.nick||"").toLowerCase());
const newLive=()=>!!net && net.serverNowSync()>=NEW_AT;
const U11_AT=Date.UTC(2026,11,9,8,50,0);   // 09:50 Stockholm time on Dec 9
const u11Live=()=>!!net && net.serverNowSync()>=U11_AT;
const xmasStarted=()=>!!net && net.serverNowSync()>=G.XMAS_FROM;
function liveVersion(){ return (U13&&xmasStarted())?12:u11Live()?11:newLive()?10:reportsLive()?9:8; }
const UPDATES=[
  {v:12,u13:true,label:"🎄 Christmas Event",date:"Dec 18, 2026",items:[["N","The Christmas event is LIVE! Open the 🎄 Christmas tab: a free Christmas Machine with Common to Ibski"],["N","17 December-only items, from Candy Cane to Ibski Christmas Skis. They're gone after New Year!"]]},
  {v:11,u13:true,label:"Update 13 · Early Access",date:"Dec 14, 2026",items:[["N","EARLY ACCESS: the school version gets new updates first!"],["N","Daily Quests (Daily Rewards tab): 3 new quests every day. Rewards: XP and free spins, and finish all 3 for 2x luck for 10 minutes"],["N","56 Mutations! Every spin has a 1 in 40 chance to give a mutated item, from Shiny (x1.5 value) to MIESKOOOOO!!!! (x100). Sell All never sells them"],["N","See every mutation you found in the Collection tab, and filter your inventory by ✨ Mutated"],["N","Collection rewards: find every item of a rarity to get +2% luck, a new profile picture and a new banner"],["N","29 new titles, like Ibski Hunter, Mutation Master, Quest Hero and Too Rich"],["N","Languages in Settings: English, Svenska, Español, Deutsch, Français, Português and Türkçe"],["N","🎄 Christmas event countdown! The event opens Friday Dec 18 at 17:00"]]},
  {v:11,label:"Update 12 · RNG Simulator 2.0",date:"Dec 13, 2026",items:[["N","CrazyGames: no nickname screen anymore. You get your CrazyGames username (or a Player name if you play as a guest)"],["N","Playing as a guest and then logging in on CrazyGames? Your Player name changes to your CrazyGames username"],["B","On tall or narrow screens the MIESKOOOOO!!!! title was cut off at the sides"],["N","School version: you keep all your old progress (no fresh start there), safe mode is on, and everyone gets the new tutorial once"],["N","Profile is never locked"],["B","Opening Profile before your first spin gave an error"],["N","Reset All Progress in Settings (Danger Zone), with a big warning and a 3 second wait"],["N","Locked tabs now show with a 🔒. Click one to see which level unlocks it. Leaderboards are never locked"],["R","FRESH START: everyone's progress was reset one time for 2.0 (your nickname is still yours). The leaderboards start over too"],["N","Anti-Level-Stop in Settings: no big LEVEL UP screen, just a small message"],["N","LEVELS! Get XP by spinning, selling, daily rewards, playing, finding new items and achievements"],["N","New players start simple: tabs unlock one by one as you level up, with a short explanation for each one"],["N","A goal bar that always shows what to do next"],["N","Spins feel better: they build up, and good items get a big rarity label"],["N","Machine lights, flying coins when you sell, and a new easier tutorial"],["N","Less text everywhere. Auto Spin settings and Odds are now folded up"],["N","Players from before levels start at Level 15, so they keep all their tabs"]]},
  {v:11,label:"Update 11.4",date:"Dec 11, 2026",items:[["N","When the server is full, a \"Server sleeping\" message shows, and Trade, Friends and Leaderboards get a lock until it wakes up. Everything else keeps working"],["N","The CrazyGames mute button now mutes all game sound"]]},
  {v:11,label:"Update 11.3",date:"Dec 11, 2026",items:[["N","Impossible and better always get the big black reveal screen again (turn on Anti-Stop if you don't want big screens)"],["B","The big reveal screen was crooked in fullscreen when the screen shook"],["N","Soda Shop! Buy sodas for extra luck (up to 25x). The shop restocks every 5 minutes and everyone gets the same stock. Can you catch the MIESKOOOOO!!!! Soda?"],["N","17 new avatars (some unlock when you find a rarity, like Ibski ⛷️ and MIESKOOOOO!!!!)"],["N","14 banners for your profile (Gold, Holy, ABTINIUM, Ibski Mountain and MIESKOOOOO!!!! need a rarity to unlock)"],["B","Very rich players stopped showing up on the leaderboards"]]},
  {v:11,label:"Update 11.2",date:"Dec 10, 2026",items:[["N","Privacy Policy and Terms & Conditions in the Rules & Privacy tab"],["B","Normal nicknames like LuckyStar were blocked by the bad-word filter"],["B","The MIESKOOOOO!!!! reveal spun the whole screen around. It now has its own (much cooler) reveal"],["B","On high machines, the big reveal screen showed up on almost every spin. Now it only shows for things that are really rare on that machine"],["N","A NON-GAMBLING note under the SPIN button: no real money, just for fun!"],["N","11 new rarities rarer than ABTINIUM: Nebulon, Quantum, Eternal, Paradox, Supreme, Ibski ⛷️, Titan, Galaxion, Hyper, ULTIMATE and MIESKOOOOO!!!!"],["N","120 new machines (#601 to #720), with THE IBSKI (#666) and THE MIESKOOOOO (#720)"],["B","Better machines only gave Secret. Now every rarity from Impossible up has a home machine where it's possible to get (pity gets it after 150 spins)"],["N","3 new achievements: Ski Season ⛷️, MIESKOOOOO!!!! and The Final Machine"]]},
  {v:11,label:"Update 11.1",date:"Dec 10, 2026",items:[["B","Making a new account said \"Check your internet\" even when the internet was fine"],["B","The game got super laggy when many players were online"],["N","Saves, online players and global announcements now use the Realtime Database, so the server doesn't get full every day"],["N","Fewer big effects (confetti and shaking) from other players' announcements, so the game stays smooth"],["N","Nicknames with bad words are no longer allowed"],["N","Safe Mode for the CrazyGames version: no chat, no custom pictures and no list of strangers online"],["B","Settings showed \"Turbo X (max)\" even if you had no Turbo"],["N","Auto Spin for Spin Pets! Pick which rarity makes it stop"],["B","The screen flickered during fast Auto Spin"],["R","Turbo IV to Turbo X (too laggy). Turbo III is now the max. If you bought Turbo IV or higher, you got all that money back!"]]},
  {v:11,date:"Dec 9, 2026",items:[["N","5 new rarities better than Holy: Cosmic, Infinity, Omega, GODLY and ABTINIUM"],["N","500 new machines (#101 to #600), from THE IMPOSSIBLE 2 up to THE ABTINIUM"],["N","Spin Pets tab: unlock for $1B, spin pets, equip 3 for extra luck and money"],["N","Global Chat tab"],["N","Custom profile picture and banner"],["N","Rebirths are better: x2 luck per rebirth, +25% sell money per rebirth, and you keep some machines"],["N","Turbo I to Turbo X (Settings → Auto Spin): Turbo I = 200% speed, Turbo II = 300%, Turbo III to X = several spins at once (up to 10)"],["N","Global announcements are only sent for items that are rare on your machine (max 1 every 20 seconds), so the server doesn't get full"],["N","Anti-Stop now works in the Crafter too"],["N","Pity is back! After 150 spins on a machine without its pity rarity, your next spin is guaranteed (for example EDE!!!! on THE BEYOND)"],["N","Trade cooldown: 1 minute between trades"],["R","Co-Owner Panel (edith is no longer co-owner)"]]},
  {v:10,label:"Update 10.2",date:"Dec 8, 2026",items:[["N","New song in Settings: 5. Food ASMR (GONE WRONG) 🍔"]]},
  {v:10,label:"Update 10.1",date:"Dec 8, 2026",items:[["N","Owners are no longer shown on the leaderboards, so it's fair for everyone"]]},
  {v:10,date:"Dec 8, 2026",items:[["N","New rarity: EDE!!!! (better than Undiscovered)"],["N","New rarity: Holy (the best rarity in the game)"],["N","Crafter tab: unlock for $1B, then combine 2 items of the same rarity + $10M to get 1 item of the next rarity"],["N","12 new item shapes and 5 special items you can only get from the Crafter"],["N","50 new machines (#51 to #100), up to THE BEYOND with 10,000,000x luck"],["N","Co-Owner Panel for edith: global messages, and events or Server Luck when an owner says yes"],["N","Pick from 4 songs in Settings, including Abtin Is Cool On Rap 🎤"],["B","The big black-screen text for Impossible and Undiscovered was squeezed into a thin column"]]},
  {v:9,label:"Update 9.3",date:"Dec 8, 2026",items:[["B","The game got stuck on the loading screen when the server was busy or full"],["B","Some browsers kept using an old copy of a game file after an update"]]},
  {v:9,label:"Update 9.2",date:"Dec 8, 2026",items:[["N","THE FINAL FIVE is paused for now. It will come back later when it's ready!"]]},
  {v:9,label:"Update 9.1",date:"Dec 7, 2026",items:[["N","Free spin switch on the Spin tab: free spins are only used when you turn it on, and they give Common to Epic"],["R","The pity meter"],["B","Owners' Force Roll only worked on themselves, not on other players"]]},
  {v:9,date:"Dec 7, 2026",items:[["N","Report System: report players from their profile. Owners get a Report Tab with Kick, Ban and Dismiss"]]},
  {v:8,label:"Update 8.4",date:"Dec 7, 2026",items:[["N","Anti-Stop switch (Settings → Auto Spin): Auto Spin keeps going and shows a small rarity popup instead of big popups"]]},
  {v:8,label:"Update 8.3",date:"Dec 7, 2026",items:[["B","Ticking \"I agree to the rules\" squeezed the box into a tiny circle"]]},
  {v:8,label:"Update 8.2",date:"Dec 7, 2026",items:[["N","Game rules! Everyone has to read and agree to them once. You can read them anytime in the new Rules tab"]]},
  {v:8,label:"Update 8.1",date:"Dec 7, 2026",items:[["N","The Report System has been changed from 6 PM to 12 PM. You're welcome! :D"]]},
  {v:8,date:"Dec 6, 2026",items:[["N","Owner Admin Panel with powers, OWNER tags and worldwide events"],["N","Choose which global announcements you see (Settings → Online)"],["N","This Updates tab!"]]},
  {v:7,date:"Dec 6, 2026",items:[["N","Auto Spin speed slider, and a rarity popup at 70% speed or faster"]]},
  {v:6,date:"Dec 6, 2026",items:[["N","The Classic machine is free forever (Common to Epic only)"]]},
  {v:5,date:"Dec 6, 2026",items:[["B","Loading screen got stuck after an update"]]},
  {v:4,date:"Dec 6, 2026",items:[["B","Logging in with Google made you lose your game. Now there's one Log in with Google button, plus Restore for old games"]]},
  {v:3,date:"Dec 6, 2026",items:[["B","The Settings button was cut off in the menu"]]},
  {v:2,date:"Dec 6, 2026",items:[["N","Online play: trading, friends, leaderboards, global announcements and unique nicknames"]]},
  {v:1,date:"Dec 6, 2026",items:[["N","RNG Simulator launched: 50 machines, 232 items, inventory, Auto Spin, pity, collection, rebirth, daily rewards and achievements"]]}
];
// 18:00 Stockholm time on Dec 8 = 17:00 UTC
const UPCOMINGS=[
  {v:9,name:"REPORT SYSTEM",desc:"Report players from their profile. Owners get a Report Tab.",at:REPORTS_AT,comp:1000,auto:true},
  {v:10,name:"EDE!!!!, HOLY, CRAFTER & 50 MACHINES",desc:"Two new rarities better than Undiscovered, the Crafter, 50 new machines, new item shapes and the Co-Owner Panel.",at:NEW_AT,comp:1000,auto:true},
  {v:11,name:"PETS, CHAT, 5 RARITIES & 500 MACHINES",desc:"Spin Pets, Global Chat, custom profile pictures, Cosmic to ABTINIUM, 500 machines, better rebirths, the return of pity and Turbo Auto Spin.",at:U11_AT,comp:1000,auto:true},
  {v:12,name:"🎄 CHRISTMAS EVENT",desc:"A free Christmas Machine with Common to Ibski and 17 December-only items. Opens Friday Dec 18 at 17:00 and lasts until New Year!",at:G.XMAS_FROM,comp:1000,auto:true},
];
let UPCOMING=null;
function pickUpcoming(){ GAME_VERSION=liveVersion(); UPCOMING=CG?null:(UPCOMINGS.find(u=>u.v>GAME_VERSION)||null); }   // CrazyGames version: no countdown
function upcomingState(){
  pickUpcoming();
  if(!UPCOMING||GAME_VERSION>=UPCOMING.v) return null;
  const left=UPCOMING.at-net.serverNowSync();
  return {left, late:left<=0};
}
function checkDelay(){
  const u=upcomingState(); if(!S||!u||!u.late||BLOCKED||UPCOMING.auto) return;
  S.delayPaid=S.delayPaid||[]; if(S.delayPaid.includes(UPCOMING.v)) return;
  S.delayPaid.push(UPCOMING.v); S.money+=UPCOMING.comp; S.stats.earned+=UPCOMING.comp;
  save(); cloudSave(true); renderTop();
  toast(`<b>Sorry, the owner forgot to publish ${esc(UPCOMING.name)}.</b> Here's ${fmt(UPCOMING.comp)} for your patience!`);
}
function cdText(ms){ const s=Math.max(0,Math.floor(ms/1000)), h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60; return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(x).padStart(2,"0"); }
function renderUpNext(){
  const u=upcomingState(), el=$("upNext"); if(!el) return;
  if(!u){ el.innerHTML=""; return; }
  const when=new Date(UPCOMING.at).toLocaleString([], {weekday:"long",hour:"2-digit",minute:"2-digit"});
  if(UPCOMING.weekend && !u.late){
    const toSat=UPCOMING.from-net.serverNowSync();
    el.innerHTML = toSat>0
      ? `<div class="upnext"><div class="muted">Coming soon</div><h2>🎮 ${esc(UPCOMING.name)}</h2><p class="muted" style="margin:4px 0 0">${esc(UPCOMING.desc)}</p><div class="cd">${cdText(toSat)}</div><div class="muted">Coming Saturday–Sunday (no exact time)</div></div>`
      : `<div class="upnext"><div class="muted">Coming soon</div><h2>🎮 ${esc(UPCOMING.name)}</h2><p class="muted" style="margin:4px 0 0">${esc(UPCOMING.desc)}</p><div class="cd">IT'S THE WEEKEND!</div><div class="muted">Coming any moment today or tomorrow. Weekend ends in ${cdText(u.left)}</div></div>`;
    return;
  }
  el.innerHTML = u.late
    ? `<div class="upnext late"><div class="muted">Coming soon</div><h2>🔜 ${esc(UPCOMING.name)}</h2><div class="cd">Sorry, the owner forgot to publish. Sadly it's delayed until tomorrow or later.</div><p style="margin:0">Here's <b>${fmt(UPCOMING.comp)}</b> for your patience! ${S&&S.delayPaid&&S.delayPaid.includes(UPCOMING.v)?"(already added to your money ✓)":""}</p></div>`
    : `<div class="upnext"><div class="muted">Coming soon</div><h2>🔜 ${esc(UPCOMING.name)}</h2><p class="muted" style="margin:4px 0 0">${esc(UPCOMING.desc)}</p><div class="cd">${cdText(u.left)}</div><div class="muted">Arrives ${esc(when)}</div></div>`;
}
let lastLive=null;
function renderUpdates(){
  renderUpNext();
  $("upLog").innerHTML=UPDATES.filter(u=>u.v<=GAME_VERSION&&(!u.u13||U13)).map((u,i)=>`<div class="uv"><h3>${esc(u.label||"Update "+u.v)}${i===0?' <span class="tagN">NEWEST</span>':""}<small>${esc(u.date)}</small></h3><ul>${u.items.map(([t,x])=>`<li><span class="${t==="B"?"tagB":t==="R"?"tagR":"tagN"}">${t==="B"?"BUG FIXED":t==="R"?"REMOVED":"NEW"}</span>${esc(x)}</li>`).join("")}</ul></div>`).join("");
  if(S && (S.seenVer||0)<GAME_VERSION){ S.seenVer=GAME_VERSION; save(); renderNav(); }
}
setInterval(()=>{ if(!net||!S) return; checkDelay();
  const lv=liveVersion();
  if(lastLive!==null && lv!==lastLive){ toast("<b>🎉 New update is live: "+esc(UPDATES.find(u=>u.v===lv)?UPDATES.find(u=>u.v===lv).items[0][1]:"")+"</b>"); sfx("win",5); renderNav(); if(view==="updates") renderUpdates(); }
  lastLive=lv;
  if(view==="updates") renderUpNext(); },1000);

/* ---------- Tutorial for new players (CrazyGames version) ---------- */
const TUT=[
  {t:"Click <b>SPIN</b> to get a random item! 🎰", at:"#spinBtn", view:"spin", done:st=>S.stats.spins>st.spins && !revealOpen},
  {t:"⭐ Nice! Every spin gives you <b>XP</b>. When you <b>level up</b>, you unlock new tabs and features!", at:"#tbLvl", view:"spin", next:true},
  {t:"Ways to get XP:<br>🎰 Spin &nbsp;💰 Sell items &nbsp;🎁 Daily rewards<br>⏱️ Play &nbsp;✨ Find new items &nbsp;🏆 Achievements", at:"#tbLvl", view:"spin", next:true},
  {t:"Your items go to your <b>Inventory</b>. Click <b>Inventory</b> 🎒", at:'#nav [data-v="inventory"]', done:()=>view==="inventory"},
  {t:"Sell items for <b>money 💰</b> and <b>XP ⭐</b>! Press <b>Sell All</b> two times (the second click is to make sure).", at:"#sellAll", view:"inventory", next:true},
  {t:"🎯 This is your <b>goal</b>. It always shows what to do next. Good luck! 🍀", at:"#goalBar", view:"spin", next:true, last:true},
];
let tutI=-1, tutStart=null, tutTimer=null;
function tutHi(){ document.querySelectorAll(".tutHi").forEach(e=>e.classList.remove("tutHi")); if(tutI<0) return; const a=TUT[tutI].at, el=typeof a==="function"?a():document.querySelector(a); if(el) el.classList.add("tutHi"); }
function tutShow(){
  const st=TUT[tutI]; if(st.view && view!==st.view) go(st.view);
  tutStart={spins:S.stats.spins};
  $("tutStepN").textContent="TUTORIAL · STEP "+(tutI+1)+" OF "+TUT.length;
  $("tutText").innerHTML=st.t; $("tutNext").hidden=!st.next; $("tutNext").textContent=st.last?"Finish ✓":"Next";
  $("tutBox").hidden=false; tutHi();
  setTimeout(()=>{ const x=document.querySelector(".tutHi"); if(x && x.getBoundingClientRect().bottom>innerHeight-20) x.scrollIntoView({block:"center",behavior:"smooth"}); },150);
}
function tutGo(i){ tutI=i; if(tutI>=TUT.length) return tutEnd(true); sfx("win",2); tutShow(); }
function tutEnd(finished){
  tutI=-1; clearInterval(tutTimer); $("tutBox").hidden=true; tutHi(); S.tutDone=true; save();
  if(finished){ sfx("win",5); toast("<b>Tutorial done! 🎉</b> Have fun!"); }
}
function startTutorial(){ tutTimer=setInterval(()=>{ if(tutI<0) return; const st=TUT[tutI];
  $("tutBox").style.visibility=revealOpen?"hidden":"visible"; tutHi();
  if(st.done && st.done(tutStart)) tutGo(tutI+1); },300);
  tutGo(0); }
$("tutStart").addEventListener("click",()=>{ $("tutAsk").hidden=true; startTutorial(); });
$("tutSkip").addEventListener("click",()=>{ $("tutAsk").hidden=true; S.tutDone=true; save(); toast("<b>Click SPIN to start! 🎰</b>"); });
$("tutNext").addEventListener("click",()=>tutGo(tutI+1));
document.addEventListener("click",e=>{ if(e.target.id!=="tutRec") return;
  S.settings.antiStop=true; S.settings.rarityPop=true; S.settings.autoSpeed=Math.max(S.settings.autoSpeed??50, Math.min(100,G.maxSpeed(S))); save(); renderSpeed();
  e.target.textContent="✓ Done!"; e.target.disabled=true; sfx("win",3); });
$("tutQuit").addEventListener("click",()=>tutEnd(false));

/* ---------- CrazyGames SDK (only in the CrazyGames version) ----------
   Saves go to CrazyGames' own storage ("Progress Save" must be ON when submitting the game).
   Logged-in CrazyGames players get their save on every device. If anything fails, the normal saving is used. */
let CGSDK=null;
function loadScript(src){ return new Promise((ok,bad)=>{ const t=document.createElement("script"); t.src=src; t.onload=ok; t.onerror=bad; document.head.appendChild(t); }); }
async function cgInit(){
  try{
    await within(loadScript("https://sdk.crazygames.com/crazygames-sdk-v3.js"),6000,null);
    const sdk=window.CrazyGames&&window.CrazyGames.SDK; if(!sdk) return;
    await within(sdk.init(),6000,null);
    CGSDK=sdk;
    // CrazyGames' mute button: always wins over the game's own sound settings (the player's settings stay saved)
    try{ const setMute=st=>{ sdkMuted=!!(st&&st.muteAudio);
        if(AC){ if(sdkMuted) AC.suspend().catch(()=>{}); else AC.resume().catch(()=>{}); }
        if(sdkMuted) stopMp3s(); else if(S) syncRap(); if(S) musicTick(); if(view==="settings") renderSettings(); };
      setMute(sdk.game.settings); sdk.game.addSettingsChangeListener(setMute); }catch(e){ console.warn("CrazyGames mute not available",e); }
    const D=sdk.data; D.getItem("rngsave");   // throws if "Progress Save" is off
    const base=net;
    net={...base,
      loadSave:async()=>{ const v=D.getItem("rngsave"); if(v){ try{ return JSON.parse(v); }catch(e){} } return base.loadSave(); },
      writeSave:async st=>{ try{ D.setItem("rngsave",JSON.stringify(st)); }catch(e){ console.warn("CrazyGames save failed",e); return base.writeSave(st); } },
      saveIsCheap:()=>true};
    console.log("CrazyGames saving is on");
    try{ sdk.user.addAuthListener(u=>{ if(u) syncCgNick(u); }); }catch(e){}
  }catch(e){ console.warn("CrazyGames SDK not used:",e); }
}
function cgGameplayStart(){ try{ if(CGSDK) CGSDK.game.gameplayStart(); }catch(e){} }

/* ---------- startup ---------- */
(async()=>{
  const cfg=window.FIREBASE_CONFIG;
  if(!MOCK && !(cfg && cfg.apiKey && !String(cfg.apiKey).includes("PASTE"))){
    $("loadMsg").innerHTML="Firebase isn't set up yet.<br>Paste your config into <b>firebase-config.js</b> (see README).<br>To test without Firebase, add <b>?mock</b> to the address.";
    document.querySelector("#loading .ring").hidden=true; return;
  }
  try{
    net=await import(MOCK?"./net-mock.js?v=52":"./net-firebase.js?v=52");
    if(CG && (!MOCK || new URLSearchParams(location.search).has("cgtest"))){ $("loadMsg").textContent="Connecting to CrazyGames…"; await cgInit(); }
    $("loadMsg").textContent="Signing in…";
    ME=await within(net.init(),15000,null);
    if(!ME) throw new Error("Firebase didn't answer. Check your internet and try again");
    await within(net.serverNow(),5000,null);
    const ban=await within(net.getBan(),5000,null);
    if(banActive(ban)){ $("loading").hidden=true; showBlock("ban","🚫 Banned",banText(ban),false); return; }
    net.watchConfig(onConfig);
    $("loadMsg").textContent="Loading your save…";
    $("loadMsg").textContent="Loading your save…";
    const cloud=await within(net.loadSave(),7000,null), local=loadLocal();
    let s=cloud;
    if(local && (!cloud || (local.stats.spins>cloud.stats.spins))) s=local;
    $("loading").hidden=true;
    if(s && s.nick){ S=fix(s); shownMoney=S.money; dirty=true; boot(); }
    else showWelcome();
  }catch(e){ console.error(e); $("loadMsg").textContent="Couldn't connect: "+(e.message||e); document.querySelector("#loading .ring").hidden=true; }
})();

