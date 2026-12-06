const MOCK=new URLSearchParams(location.search).has("mock");
let net;
const {TIERS,ITEMS,MACHINES,ACH,DAILY,COLL_MILESTONES,PITY_SPINS,fmt,oneIn}=G;
const $=id=>document.getElementById(id);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KEY="rngsim-save-v1";
let S=null;

/* ---------- save / load ---------- */
function loadLocal(){ try{ const raw=localStorage.getItem(KEY+":"+net.myUid()); if(raw){ const s=JSON.parse(raw); if(s&&s.v===1&&s.nick) return fix(s);} }catch(e){} return null; }
function fix(s){ const d=G.newState(s.nick); for(const k in d) if(s[k]===undefined) s[k]=d[k];
  for(const k in d.settings) if(s.settings[k]===undefined) s.settings[k]=d.settings[k];
  for(const k in d.stats) if(s.stats[k]===undefined) s.stats[k]=d.stats[k]; return s; }
let saveT=0, dirty=false, lastCloud=0, cloudBusy=false;
function save(){ dirty=true; clearTimeout(saveT); saveT=setTimeout(()=>{ try{ localStorage.setItem(KEY+":"+net.myUid(),JSON.stringify(S)); }catch(e){} },250); }
async function cloudSave(force){
  if(!S||!dirty||cloudBusy) return; if(!force && Date.now()-lastCloud<10000) return;
  cloudBusy=true; dirty=false; lastCloud=Date.now();
  try{ await net.writeSave(S); }catch(e){ dirty=true; console.warn("save failed",e); }
  cloudBusy=false;
}
setInterval(()=>cloudSave(false),2000);
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden"){ cloudSave(true); publishNow(); } });
window.addEventListener("beforeunload",()=>{ try{ if(S) localStorage.setItem(KEY+":"+net.myUid(),JSON.stringify(S)); }catch(e){} cloudSave(true); });

/* ---------- item art ---------- */
const P={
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
 cube:'<path d="M32 6L56 19V45L32 58L8 45V19Z"/><path d="M8 19L32 32L56 19M32 32V58" stroke="#0005" stroke-width="2" fill="none"/>'
};
function art(it, unknown){
  const sh=P[it.shape]||P.gem;
  if(unknown) return `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#1d1430" stroke="#3b2a58" stroke-width="2" color="#1d1430">${sh}</g><text x="32" y="40" text-anchor="middle" font-family="Chakra Petch" font-size="22" fill="#7d6aa0">?</text></svg>`;
  const h=it.hue, t=it.t, l=t>=6?70:55;
  const extra = t>=7 ? `<circle cx="32" cy="32" r="30" fill="none" stroke="hsl(${(h+120)%360} 100% 70%)" stroke-width="1.5" stroke-dasharray="3 5"/>` : "";
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${extra}<g fill="hsl(${h} 80% ${l}%)" stroke="hsl(${h} 70% ${l-28}%)" stroke-width="2" stroke-linejoin="round" color="hsl(${h} 80% ${l}%)">${sh}</g><ellipse cx="25" cy="22" rx="7" ry="4" fill="#fff" opacity=".45" transform="rotate(-30 25 22)"/></svg>`;
}
function avatar(i,size){
  const h=(i*53+280)%360, f=["M20 40q12 10 24 0","M22 42h20","M20 44q12-8 24 0","M22 40q10 6 20 0"][i%4];
  return `<svg viewBox="0 0 64 64" width="${size||64}" height="${size||64}" aria-hidden="true"><rect width="64" height="64" fill="hsl(${h} 70% 30%)"/><circle cx="32" cy="34" r="20" fill="hsl(${h} 85% 62%)"/><circle cx="25" cy="30" r="3.5" fill="#160b29"/><circle cx="39" cy="30" r="3.5" fill="#160b29"/><path d="${f}" stroke="#160b29" stroke-width="3" fill="none" stroke-linecap="round"/>${i%3===0?`<path d="M14 18l8 6M50 18l-8 6" stroke="hsl(${h} 85% 75%)" stroke-width="4" stroke-linecap="round"/>`:""}</svg>`;
}

/* ---------- sound ---------- */
let AC=null, musicT=0, musicStep=0, musicGain=null;
function ac(){ if(!AC){ try{ AC=new (window.AudioContext||window.webkitAudioContext)(); musicGain=AC.createGain(); musicGain.connect(AC.destination); }catch(e){} } if(AC&&AC.state==="suspended") AC.resume(); return AC; }
function tone(freq,dur,type,vol,delay){
  if(!S||S.settings.mute) return; const a=ac(); if(!a) return;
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
    const base=[330,392,440,523,587,659,784,880,988,1047][tier||0];
    tone(base,.15,"triangle",.2); if(tier>=2) tone(base*1.25,.15,"triangle",.18,.08); if(tier>=3) tone(base*1.5,.3,"triangle",.18,.16);
    if(tier>=5){ tone(base*2,.5,"sawtooth",.12,.26); tone(base*.5,.6,"sine",.25,0); }
  }
  else if(kind==="mystery"){ [55,58,61.7].forEach((f,i)=>tone(f,4.5,"sawtooth",.18,i*.4)); tone(1760,3,"sine",.05,1.5); }
}
const MEL=[262,330,392,523,392,330,294,349,440,587,440,349,247,311,370,494,370,311,262,330,392,659,523,392];
function musicTick(){
  if(!S||S.settings.mute||S.settings.music<=0||musicPaused||!AC) return;
  const n=MEL[musicStep++%MEL.length], t=AC.currentTime;
  const o=AC.createOscillator(), g=AC.createGain(); o.type="triangle"; o.frequency.value=n/2;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.06*S.settings.music,t+.02); g.gain.exponentialRampToValueAtTime(.0001,t+.32);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+.35);
  if(musicStep%4===1){ const b=AC.createOscillator(), bg=AC.createGain(); b.type="sine"; b.frequency.value=n/4; bg.gain.setValueAtTime(.08*S.settings.music,t); bg.gain.exponentialRampToValueAtTime(.0001,t+1); b.connect(bg); bg.connect(AC.destination); b.start(t); b.stop(t+1.05); }
}
let musicPaused=false;
function startMusic(){ if(musicT) return; ac(); musicT=setInterval(musicTick,300); }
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
const VIEWS=[["spin","Spin"],["machines","Machines"],["inventory","Inventory"],["trade","Trade"],["friends","Friends"],["collection","Collection"],["rebirth","Rebirth"],["daily","Daily Rewards"],["leaderboards","Leaderboards"],["achievements","Achievements"],["profile","Profile"],["settings","Settings"]];
let view="spin";
function renderNav(){
  const dailyReady=S&&G.dailyState(S,new Date(net.serverNowSync())).canClaim, rbReady=S&&S.money>=G.rebirthCost(S.rebirths);
  $("nav").innerHTML=VIEWS.map(([k,n])=>`<button data-v="${k}" aria-current="${k===view}">${n}${(k==="daily"&&dailyReady)||(k==="rebirth"&&rbReady)||(k==="friends"&&friendReqs>0)?'<span class="dot"></span>':""}</button>`).join("");
}
$("nav").addEventListener("click",e=>{const b=e.target.closest("button[data-v]"); if(b) go(b.dataset.v);});
function go(v){
  view=v; if(location.hash!=="#"+v) history.replaceState(null,"","#"+v);
  document.querySelectorAll(".view").forEach(s=>s.hidden=s.id!=="v-"+v);
  renderNav(); renderView(); window.scrollTo({top:0});
}
function renderView(){ ({spin:renderSpin,machines:renderMachines,inventory:renderInv,trade:renderTrade,friends:renderFriends,collection:renderColl,rebirth:renderRebirth,daily:renderDaily,leaderboards:renderLB,achievements:renderAch,profile:renderProfile,settings:renderSettings})[view](); }

/* ---------- top bar ---------- */
let shownMoney=0, moneyRaf=0;
function renderTop(){
  $("tbNick").textContent=S.nick; $("tbTitle").textContent=S.title; $("tbAvatar").innerHTML=avatar(S.avatar,34);
  $("tbFree").textContent=S.free+" free spin"+(S.free===1?"":"s");
  const now=Date.now(), lb=G.luckBonus(S,now), bm=G.boostMult(S,now);
  $("tbLuck").textContent="Luck x"+(+lb.toFixed(2))+(bm>1?" ("+bm+"x boost "+Math.ceil((S.boost.until-now)/60000)+"m)":"");
  if(!moneyRaf) moneyRaf=requestAnimationFrame(tickMoney);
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
function renderSpin(){
  const M=MACHINES[S.machine], cab=$("cab");
  machineVars(cab,M); cab.className="cab "+M.frame;
  $("stage").className="stage a-"+M.anim+(spinning?" spinning":"");
  $("mName").textContent=M.name;
  $("mSub").textContent="Machine #"+(M.i+1)+" · "+M.anim+" spin";
  $("mSelect").innerHTML=S.unlocked.slice().sort((a,b)=>a-b).map(i=>`<option value="${i}" ${i===S.machine?"selected":""}>#${i+1} ${esc(MACHINES[i].name)}</option>`).join("");
  $("orbit").innerHTML=[0,1,2,3,4,5].map(k=>`<span style="transform:rotate(${k*60}deg) translateY(-110px)"></span>`).join("");
  const now=Date.now(), luck=G.effLuck(S,S.machine,now);
  $("cabStats").innerHTML=`<span class="pill">Price ${M.price===0?"FREE":fmt(M.price)}</span><span class="pill">Luck ${M.luck}x</span><span class="pill">Your luck ${+luck.toFixed(1)}x</span>`;
  updateSpinBtn();
  const dist=G.machineDist(S.machine,luck), pt=G.pityTier(dist), pc=S.pity[S.machine]||0;
  $("pityFill").style.width=(pc/PITY_SPINS*100)+"%";
  $("pityTxt").innerHTML=`${pc} / ${PITY_SPINS} spins without <span class="tname t${pt}">${TIERS[pt].n}</span> or better. At ${PITY_SPINS}, your next spin on this machine is guaranteed ${TIERS[pt].n} or better.`;
  $("oddsBody").innerHTML=dist.map((p,t)=>`<tr class="t${t}"><td><span class="tname">${TIERS[t].n}</span></td><td>${oneIn(p)}</td><td>${(p*100<0.01?"<0.01":(p*100).toFixed(2))}%</td></tr>`).join("");
  $("stopSel").innerHTML=TIERS.map((t,i)=>`<option value="${i}" ${S.auto.stop===i?"selected":""}>${t.n} or better</option>`).join("")+`<option value="99" ${S.auto.stop===99?"selected":""}>Never stop for items</option>`;
  $("autoSell").innerHTML=TIERS.map((t,i)=>`<label class="t${i}"><input type="checkbox" data-t="${i}" ${S.auto.sell[i]?"checked":""}><span class="tname">${t.n}</span></label>`).join("");
  renderRecent();
}
function updateSpinBtn(){
  const M=MACHINES[S.machine], free=S.free>0;
  $("spinBtn").textContent = M.price===0 ? "SPIN · FREE" : free ? "SPIN (free spin)" : "SPIN "+fmt(M.price);
  $("spinBtn").disabled = spinning || !G.canAfford(S,S.machine);
  $("autoBtn").textContent = autoOn ? "Stop" : "Auto Spin";
  $("autoBtn").className = "btn "+(autoOn?"red":"");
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
  if(spinning||revealOpen) return;
  opts=opts||{};
  const now=Date.now();
  const r = opts.emergency ? G.emergencySpin(S,now) : G.spin(S,now,{autoSell:autoOn});
  if(!r.ok){ if(r.reason==="money"){ sfx("bad"); toast("Not enough money. Sell items or pick a cheaper machine."); stopAuto(); } updateSpinBtn(); return; }
  if(opts.emergency) renderSpin();
  const M=MACHINES[S.machine];
  spinning=true; $("stage").classList.add("spinning"); $("stage").classList.remove("landed"); updateSpinBtn();
  const sp=(S.settings.autoSpeed??50)/100;
  const dur = S.settings.reduce ? 60 : autoOn ? Math.round(700-630*sp) : 900;
  const iv=setInterval(()=>{ const f=POOL[Math.floor(Math.random()*POOL.length)]; slotShow(f,""); sfx("tick"); }, 70);
  renderTop();
  setTimeout(()=>{
    clearInterval(iv); spinning=false;
    const st=$("stage"); st.classList.remove("spinning"); st.classList.add("landed");
    const it=r.item, dist=G.machineDist(S.machine,G.effLuck(S,S.machine,now));
    slotShow(it, `${TIERS[it.t].n} · ${oneIn(dist[it.t]*it.w)} · ${fmt(it.price)}${r.autoSold?" · auto-sold":""}${r.full?" (inventory full)":""}${r.guaranteed?" · PITY!":""}`);
    recent.unshift({...it,sold:r.autoSold}); recent=recent.slice(0,15); renderRecent();
    sfx("win",it.t);
    if(autoOn && it.t>=2 && S.settings.rarityPop && (S.settings.autoSpeed??50)>=70) rarityPop(it.t);
    afterSpin(r,dist);
  }, dur);
}
function afterSpin(r,dist){
  const it=r.item;
  if(it.t>=4) net.announce({nick:S.nick, itemId:it.id, tier:it.t, odds:oneIn(dist[it.t]*it.w), machine:MACHINES[S.machine].name, value:it.price}).catch(e=>console.warn(e));
  if(it.t>=4) publishNow();
  const ach=G.checkAch(S); ach.forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`));
  const cr=G.checkCollection(S); cr.forEach(i=>toast(`<b>Collection ${Math.round(COLL_MILESTONES[i][0]*100)}%!</b> Reward: ${COLL_MILESTONES[i][1]}`));
  save(); renderTop(); renderNav();
  const stopHere = autoOn && it.t>=S.auto.stop;
  if(stopHere) stopAuto("Auto Spin stopped: you got "+TIERS[it.t].n+"!");
  if(it.t>=6) showReveal(it,dist,r);
  else{
    if(it.t>=4){ toast(`<b>${TIERS[it.t].n}!</b> ${esc(it.name)} · ${oneIn(dist[it.t]*it.w)}`,it.t); confetti(it.t===4?80:140,[TIERS[it.t].c,"#fff","#ffe9a8"]); if(it.t===5) shake(); }
    if(view==="spin") renderSpin();
    continueAuto();
  }
}
let popT=0;
function rarityPop(t){
  const el=$("rarPop"); el.className="rpop t"+t; el.textContent="You got "+TIERS[t].n.toUpperCase()+"!";
  el.hidden=false; el.style.animation="none"; void el.offsetWidth; el.style.animation="";
  clearTimeout(popT); popT=setTimeout(()=>{ el.hidden=true; },1500);
}
function rwText(rw){ return [rw.money?"+"+fmt(rw.money):"", rw.free?"+"+rw.free+" free spins":"", rw.title?'Title "'+esc(rw.title)+'"':""].filter(Boolean).join(", "); }
function continueAuto(){
  if(!autoOn) return;
  if(!G.canAfford(S,S.machine)){ stopAuto("Auto Spin stopped: out of money."); return; }
  setTimeout(()=>{ if(autoOn) doSpin(); }, S.settings.reduce?120:Math.round(400-360*(S.settings.autoSpeed??50)/100));
}
function stopAuto(msg){ if(autoOn&&msg) toast(msg); autoOn=false; if(S) updateSpinBtn(); }
$("spinBtn").addEventListener("click",()=>{ sfx("click"); doSpin(); });
$("autoBtn").addEventListener("click",()=>{ sfx("click"); if(autoOn){ stopAuto(); return; } if(!G.canAfford(S,S.machine)){ toast("You can't afford this machine right now."); return;} autoOn=true; updateSpinBtn(); doSpin(); });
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
  const odds=oneIn(dist[it.t]*it.w), M=MACHINES[S.machine];
  const html=`<div class="card"><div class="tn tname t${it.t}">${TIERS[it.t].n.toUpperCase()}</div>${art(it)}<h2>${esc(it.name)}</h2>
    <p class="muted" style="margin:0 0 6px">${esc(it.desc)}</p>
    <p style="margin:0"><b>${odds}</b> on ${esc(M.name)} · sells for <b>${fmt(it.price)}</b>${r.autoSold?" (auto-sold)":""}</p>
    <button class="btn acc" id="revOk" style="margin-top:18px;min-width:180px">Continue</button></div>`;
  const box=$("revealBox"), ov=$("reveal");
  const open=()=>{ box.className="reveal t"+it.t; box.innerHTML=html; ov.hidden=false; $("revOk").focus();
    confetti(it.t>=8?320:200,[TIERS[it.t].c,"#fff","#ff5f6d","#5bff9c","#4fc3ff"]); shake(); sfx("win",it.t); };
  if(it.t>=8){
    musicPaused=true; const bo=$("blackout"), msg=$("boMsg");
    msg.textContent = it.t===9 ? "SOMETHING IS WATCHING YOU." : "YOU WEREN'T SUPPOSED TO GET THIS.";
    bo.hidden=false; msg.classList.remove("on"); sfx("mystery"); shake();
    setTimeout(()=>msg.classList.add("on"), S.settings.reduce?10:900);
    setTimeout(()=>{ bo.hidden=true; open(); }, S.settings.reduce?1500:5200);
  } else open();
}
document.addEventListener("click",e=>{
  if(e.target.id==="revOk"){ $("reveal").hidden=true; revealOpen=false; musicPaused=false; if(view==="spin") renderSpin(); continueAuto(); }
});

/* ---------- MACHINES ---------- */
function renderMachines(){
  const now=Date.now();
  $("mgrid").innerHTML=MACHINES.map(M=>{
    const un=S.unlocked.includes(M.i), dist=G.machineDist(M.i,M.luck*G.luckBonus(S,now)), needRb=S.rebirths<M.rebirth;
    const best=[4,5,6,7].map(t=>`<div class="mrow t${t}"><span class="tname">${TIERS[t].n}</span><b>${oneIn(dist[t])}</b></div>`).join("");
    const all=dist.map((p,t)=>`<div class="mrow t${t}"><span class="tname">${TIERS[t].n}</span><b>${oneIn(p)}</b></div>`).join("");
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
$("mgrid").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(b.dataset.unlock){ const r=G.unlockMachine(S,+b.dataset.unlock); if(r.ok){ sfx("sell"); toast("<b>Unlocked "+esc(MACHINES[+b.dataset.unlock].name)+"!</b>"); G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); save(); renderTop(); renderMachines(); } }
  else if(b.dataset.go){ setMachine(+b.dataset.go); go("spin"); }
  else if(b.dataset.auto){ setMachine(+b.dataset.auto); go("spin"); $("autoBtn").click(); }
});

/* ---------- INVENTORY ---------- */
let sellArm=0;
function renderInv(){
  const f=$("invFilter");
  if(!f.options.length) f.innerHTML=`<option value="all">All rarities</option><option value="fav">Favorites</option><option value="lock">Locked</option>`+TIERS.map((t,i)=>`<option value="${i}">${t.n}</option>`).join("");
  const q=$("invSearch").value.trim().toLowerCase(), fv=f.value, so=$("invSort").value;
  let rows=Object.entries(S.inv).map(([k,e])=>({it:ITEMS[+k],e}));
  if(q) rows=rows.filter(r=>r.it.name.toLowerCase().includes(q));
  if(fv==="fav") rows=rows.filter(r=>r.e.fav); else if(fv==="lock") rows=rows.filter(r=>r.e.lock); else if(fv!=="all") rows=rows.filter(r=>r.it.t===+fv);
  const cmp={rarity:(a,b)=>b.it.t-a.it.t||b.it.price-a.it.price, value:(a,b)=>b.it.price*b.e.q-a.it.price*a.e.q, date:(a,b)=>b.e.at-a.e.at, qty:(a,b)=>b.e.q-a.e.q}[so];
  rows.sort(cmp);
  $("invCount").textContent=G.invCount(S).toLocaleString("en-US")+" / "+G.capacity(S).toLocaleString("en-US")+" items";
  $("invValue").textContent="Total value "+fmt(G.invValue(S));
  $("invGrid").innerHTML = rows.length ? rows.map(({it,e})=>`<div class="icard t${it.t}">
    <span class="qty">x${e.q}</span>
    <div class="tg"><button class="tgb" data-fav="${it.id}" aria-pressed="${e.fav}" aria-label="Favorite" title="Favorite">★</button><button class="tgb" data-lock="${it.id}" aria-pressed="${e.lock}" aria-label="Lock" title="Lock (can't be sold)">${e.lock?"🔒":"🔓"}</button></div>
    <button class="ic" data-info="${it.id}" aria-label="Item details">${art(it)}</button>
    <div class="nm">${esc(it.name)}</div>
    <div class="row"><span class="tname">${TIERS[it.t].n}</span><b>${fmt(it.price)}</b></div>
    <div class="acts"><button class="btn sm" data-sell="${it.id}" ${e.lock?"disabled":""}>Sell 1</button>${e.q>1?`<button class="btn sm" data-sellall="${it.id}" ${e.lock?"disabled":""}>Sell all ${e.q}</button>`:""}</div>
  </div>`).join("") : `<div class="empty" style="grid-column:1/-1">${Object.keys(S.inv).length?"No items match.":"Your inventory is empty. Go spin!"}</div>`;
}
["invSearch","invFilter","invSort"].forEach(id=>$(id).addEventListener("input",renderInv));
$("invGrid").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return;
  const d=b.dataset;
  if(d.fav){ const x=S.inv[d.fav]; x.fav=!x.fav; }
  else if(d.lock){ const x=S.inv[d.lock]; x.lock=!x.lock; G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); }
  else if(d.sell){ const g=G.sell(S,+d.sell,1); if(g){ sfx("sell"); toast("Sold for "+fmt(g)); } }
  else if(d.sellall){ const g=G.sell(S,+d.sellall,S.inv[d.sellall].q); if(g){ sfx("sell"); toast("Sold for "+fmt(g)); } }
  else if(d.info){ itemInfo(+d.info); return; }
  G.checkAch(S); save(); renderTop(); renderInv(); renderNav();
});
$("sellAll").addEventListener("click",()=>{
  const fv=$("invFilter").value, filt = /^\d$/.test(fv) ? (it=>it.t===+fv) : null;
  if(Date.now()-sellArm>3000){ sellArm=Date.now(); $("sellAll").textContent="Click again to confirm"; setTimeout(()=>$("sellAll").textContent="Sell All",3000); return; }
  sellArm=0; $("sellAll").textContent="Sell All";
  const g=G.sellAll(S,filt); if(g){ sfx("sell"); toast("Sold everything (except locked and favorites) for <b>"+fmt(g)+"</b>"); }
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
  const nFound=Object.keys(S.found).length, pct=G.collectionPct(S);
  const best=S.stats.bestId>=0?ITEMS[S.stats.bestId]:null;
  $("cstats").innerHTML=`<div class="panel"><span class="muted">Discovered</span><b>${nFound} / ${ITEMS.length}</b></div>
    <div class="panel"><span class="muted">Completion</span><b>${(pct*100).toFixed(1)}%</b></div>
    <div class="panel t${best?best.t:0}"><span class="muted">Rarest item</span><b class="tname" style="font-size:20px">${best?esc(best.name):"None yet"}</b></div>
    <div class="panel"><span class="muted">Collection luck bonus</span><b>+${Math.round(G.collBonus(S)*100)}%</b></div>`;
  $("cms").innerHTML=COLL_MILESTONES.map(([p,txt],i)=>`<span class="${S.collRewards.includes(i)?"got":""}">${Math.round(p*100)}%: ${txt}</span>`).join("");
  let html="";
  TIERS.forEach((t,ti)=>{
    const list=ITEMS.filter(i=>i.t===ti), got=list.filter(i=>S.found[i.id]).length;
    html+=`<h2 class="t${ti}" style="font-size:22px;margin-top:8px"><span class="tname">${t.n}</span> <span class="muted" style="font-size:16px">${got}/${list.length}</span></h2>
      <div class="cgrid">${list.map(it=>{const n=S.found[it.id]||0; return `<button class="citem t${it.t} ${n?"":"unk"}" data-info="${it.id}">${art(it,!n)}<div class="n">${n?esc(it.name):"???"}</div><div class="muted">${n?"x"+n+" obtained":(it.ex?"Exclusive":"Not found")}</div></button>`}).join("")}</div>`;
  });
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
  $("rbGet").innerHTML=`<li>Permanent luck: x${1+G.REBIRTH_LUCK*S.rebirths} → <b>x${1+G.REBIRTH_LUCK*n}</b></li>
    <li>Title: <b>${n<=5?titles[n-1]:"Reborn x"+n}</b></li>
    ${n<=5?`<li>Exclusive item: <b>Rebirth Crest ${["I","II","III","IV","V"][n-1]}</b></li><li>Unlocks the right to buy machine <b>#${45+n} ${esc(MACHINES[44+n].name)}</b></li>`:""}
    <li>Inventory space: ${G.capacity(S).toLocaleString("en-US")} → <b>${(G.capacity(S)+500).toLocaleString("en-US")}</b></li>`;
}
$("rbBtn").addEventListener("click",()=>{
  openModal(`<h2>Rebirth now?</h2><p>Your money, unlocked machines, pity meters and every item that is <b>not locked</b> will be reset. Lock items in Inventory first if you want to keep them.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-close>Cancel</button><button class="btn acc" id="rbYes">Yes, rebirth</button></div>`);
});
document.addEventListener("click",e=>{
  if(e.target.id!=="rbYes") return;
  if(S.escrow){ closeModal(); toast("Finish your trade before rebirthing."); return; }
  stopAuto(); const r=G.rebirth(S); closeModal();
  if(r.ok){ shownMoney=0; confetti(250,["#b14dff","#ff4fd8","#fff"]); shake(); sfx("win",7); toast("<b>Rebirth complete!</b> Luck is now x"+(1+G.REBIRTH_LUCK*S.rebirths)); G.checkAch(S).forEach(a=>toast(`<b>Achievement: ${esc(a.name)}</b><br>${rwText(a.rw)}`)); G.checkCollection(S); save(); renderTop(); renderNav(); renderRebirth(); }
});

/* ---------- DAILY ---------- */
function renderDaily(){
  const st=G.dailyState(S,new Date(net.serverNowSync()));
  $("dTxt").textContent=`Streak: ${S.daily.streak} day${S.daily.streak===1?"":"s"}. `+(st.canClaim?"Today's reward is ready!":"Come back tomorrow for Day "+(st.day+1)+".");
  $("days").innerHTML=DAILY.map((d,i)=>`<div class="day ${i<st.day?"done":""} ${i===st.day&&st.canClaim?"now":""}"><b>Day ${i+1}</b><span>${esc(d.txt)}</span>${i<st.day?'<span class="muted">Claimed</span>':""}</div>`).join("");
  $("dClaim").disabled=!st.canClaim;
}
$("dClaim").addEventListener("click",async()=>{
  $("dClaim").disabled=true; let t;
  try{ t=await net.serverNow(); }catch(e){ toast("Couldn't reach the server clock. Try again."); renderDaily(); return; }
  const r=G.claimDaily(S,new Date(t)); if(!r.ok){ renderDaily(); return; }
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
function renderProfile(){
  $("pAv").innerHTML=avatar(S.avatar,120); $("pNick").textContent=S.nick; $("pTitle").textContent=S.title;
  $("pTitleSel").innerHTML=S.titles.map(t=>`<option ${t===S.title?"selected":""}>${esc(t)}</option>`).join("");
  $("pAvs").innerHTML=[0,1,2,3,4,5,6,7].map(i=>`<button data-av="${i}" aria-pressed="${S.avatar===i}" aria-label="Avatar ${i+1}">${avatar(i,44)}</button>`).join("");
  const best=S.stats.bestId>=0?ITEMS[S.stats.bestId]:null;
  const kv=[["Money",fmt(S.money)],["Total earned",fmt(S.stats.earned)],["Total spins",S.stats.spins.toLocaleString("en-US")],["Items sold",S.stats.sold.toLocaleString("en-US")],
    ["Rarest item",best?`<span class="tname t${best.t}">${esc(best.name)}</span>`:"None"],["Rebirths",S.rebirths],["Achievements",ACH.filter(a=>S.ach[a[0]]).length+" / "+ACH.length],
    ["Collection",(G.collectionPct(S)*100).toFixed(1)+"%"],["Machines unlocked",S.unlocked.length+" / 50"],["Account created",new Date(S.created).toLocaleDateString()]];
  $("pStats").innerHTML=kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join("");
}
$("pTitleSel").addEventListener("change",e=>{ S.title=e.target.value; save(); renderTop(); renderProfile(); });
$("pAvs").addEventListener("click",e=>{ const b=e.target.closest("[data-av]"); if(!b) return; S.avatar=+b.dataset.av; save(); renderTop(); renderProfile(); });

/* ---------- SETTINGS ---------- */
const NICK_RE=/^[A-Za-z0-9_]{3,16}$/;
function applySettings(){
  document.documentElement.dataset.acc=S.settings.theme;
  document.body.classList.toggle("reduce",S.settings.reduce);
}
function renderSpeed(){ const v=S.settings.autoSpeed??50; $("sSpeed").value=v; $("sSpeedVal").textContent=v+"%"; $("sPopRow").hidden=v<70; $("sPop").checked=!!S.settings.rarityPop; }
$("sSpeed").addEventListener("input",e=>{ const was=(S.settings.autoSpeed??50)>=70; S.settings.autoSpeed=+e.target.value; save(); renderSpeed(); if(!was && S.settings.autoSpeed>=70) toast("<b>Unlocked:</b> rarity popup setting!"); });
$("sPop").addEventListener("change",e=>{ S.settings.rarityPop=e.target.checked; save(); });
function renderSettings(){
  renderSpeed();
  $("sNick").value=S.nick; $("sMusic").value=S.settings.music; $("sSfx").value=S.settings.sfx;
  $("sMute").checked=S.settings.mute; $("sShake").checked=S.settings.shake; $("sReduce").checked=S.settings.reduce; $("sTheme").value=S.settings.theme;
  renderAccount();
  try{ $("sCode").value=btoa(unescape(encodeURIComponent(JSON.stringify(S)))); }catch(e){ $("sCode").value=""; }
}
$("sNickBtn").addEventListener("click",async()=>{
  const v=$("sNick").value.trim();
  if(!NICK_RE.test(v)){ $("sNickMsg").textContent="Use 3 to 16 letters, numbers or _."; return; }
  if(v===S.nick){ $("sNickMsg").textContent="That's already your nickname."; return; }
  $("sNickMsg").textContent="Checking…";
  const r=await net.claimNick(v,S.nick);
  if(r==="taken"){ $("sNickMsg").textContent="Sorry, "+v+" is already taken."; return; }
  if(r!=="ok"){ $("sNickMsg").textContent="Couldn't save. Check your connection."; return; }
  S.nick=v; save(); cloudSave(true); publishNow(); renderTop(); $("sNickMsg").textContent="Saved! You are now "+v+".";
});
$("sMusic").addEventListener("input",e=>{ S.settings.music=+e.target.value; save(); startMusic(); });
$("sSfx").addEventListener("input",e=>{ S.settings.sfx=+e.target.value; save(); });
$("sSfx").addEventListener("change",()=>sfx("win",2));
$("sMute").addEventListener("change",e=>{ S.settings.mute=e.target.checked; save(); });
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
$("sReset").addEventListener("click",()=>{
  if(Date.now()-resetArm>4000){ resetArm=Date.now(); $("sMsg").textContent="This deletes ALL progress. Click Reset game again within 4 seconds to confirm."; return; }
  if(S.escrow){ $("sMsg").textContent="Finish or cancel your trade first."; return; }
  stopAuto(); const n=S.nick, c=S.created; S=G.newState(n); S.created=c; shownMoney=0; resetArm=0; save(); cloudSave(true); publishNow(); applySettings(); renderTop(); renderNav(); renderSettings(); $("sMsg").textContent="Progress reset. Your nickname is kept.";
});

/* ---------- welcome ---------- */
function showWelcome(){ renderRestore("wRestore"); $("welcome").hidden=false; $("wNick").value=""; $("wNick").focus(); }
let starting=false;
async function startGame(){
  const v=$("wNick").value.trim();
  if(!NICK_RE.test(v)){ $("wMsg").textContent="Nickname must be 3 to 16 letters, numbers or _."; $("wMsg").style.color="var(--bad)"; sfx("bad"); return; }
  if(starting) return; starting=true; $("wStart").disabled=true; $("wMsg").textContent="Checking name…";
  const r=await net.claimNick(v,null).catch(()=>"error");
  starting=false; $("wStart").disabled=false;
  if(r==="taken"){ $("wMsg").textContent="⚠ "+v+" is already taken. Try another nickname."; $("wMsg").style.color="var(--bad)"; sfx("bad"); return; }
  if(r!=="ok"){ $("wMsg").textContent="Couldn't connect. Check your internet and try again."; $("wMsg").style.color="var(--bad)"; return; }
  S=G.newState(v); S.id=net.myUid(); shownMoney=0; save(); await cloudSave(true); await publishNow(); $("welcome").hidden=true; boot(); startMusic();
  toast("<b>Welcome, "+esc(v)+"!</b> Classic is free forever, and you have 10 free spins for better machines. Good luck!");
}
$("wStart").addEventListener("click",startGame);
$("wNick").addEventListener("keydown",e=>{ if(e.key==="Enter") startGame(); });
let nickT=0;
$("wNick").addEventListener("input",()=>{ const v=$("wNick").value.trim(); const m=$("wMsg"); m.style.color="";
  clearTimeout(nickT);
  if(!v){ m.textContent="3 to 16 letters, numbers or _"; return; }
  if(!NICK_RE.test(v)){ m.textContent="Only letters, numbers or _, 3 to 16 long."; return; }
  m.textContent="Checking…";
  nickT=setTimeout(async()=>{ const o=await net.nickOwner(v).catch(()=>undefined); if($("wNick").value.trim()!==v) return;
    if(o===undefined){ m.textContent="Couldn't check right now."; }
    else if(o && o!==net.myUid()){ m.textContent="⚠ "+v+" is already taken."; m.style.color="var(--bad)"; }
    else { m.textContent="✓ "+v+" is available!"; m.style.color="var(--good)"; } },350);
});

function boot(){
  applySettings(); startOnline();
  const h=location.hash.slice(1); view=VIEWS.some(v=>v[0]===h)?h:"spin";
  renderTop(); go(view);
}
window.addEventListener("hashchange",()=>{ const h=location.hash.slice(1); if(S&&VIEWS.some(v=>v[0]===h)&&h!==view) go(h); });
/* ================= ONLINE: presence, announcements, trading, friends, leaderboards, profiles ================= */
let ME=null, onlineStarted=false, friendReqs=0, friendDocs=[], annSeen=null, annList=[], activeTrade=null, tradeUnsub=null, lastTrade=null, invitesSeen=new Set(), shownInvite=null;
const pubCache=new Map();
const isOnline=p=>p && p.lastSeen && net.serverNowSync()-p.lastSeen<70000;
let lastPub=0, pubBusy=false;
function pubData(){
  return {nick:S.nick, nickLower:S.nick.toLowerCase(), avatar:S.avatar, title:S.title, created:S.created, money:Math.floor(S.money), spins:S.stats.spins,
    bestId:S.stats.bestId, bestTier:S.stats.best, bestScore:S.stats.bestId>=0?Math.round(G.baseOdds(S.stats.bestId)):0, rebirths:S.rebirths,
    collPct:Math.round(G.collectionPct(S)*1000)/10, trades:S.stats.trades||0, earned:Math.floor(S.stats.earned), achN:Object.keys(S.ach).length, tradeFrom:S.settings.tradeFrom};
}
async function publishNow(){
  if(!S||pubBusy) return; pubBusy=true; lastPub=Date.now();
  try{ await net.publish(pubData()); }catch(e){ console.warn("publish failed",e); }
  pubBusy=false;
}
async function getPub(uid,fresh){
  const c=pubCache.get(uid);
  if(c && !fresh && Date.now()-c.t<25000) return c.p;
  const p=await net.getUser(uid).catch(()=>null); pubCache.set(uid,{p,t:Date.now()}); return p;
}
function pName(p){ return p?esc(p.nick||"Player"):"Unknown player"; }

function startOnline(){
  if(onlineStarted) return; onlineStarted=true;
  publishNow();
  setInterval(()=>{ if(Date.now()-lastPub>25000) publishNow(); },5000);
  const cnt=async()=>{ try{ const n=await net.countOnline(); $("tbOnline").innerHTML=`<span class="on yes"></span>${n} online`; }catch(e){} };
  cnt(); setInterval(cnt,30000);
  net.watchAnnouncements(onAnnouncements);
  net.watchInvites(onInvites);
  net.watchFriends(onFriends);
  recoverTrade();
  setInterval(()=>{ if(view==="trade") loadOnlineList(); if(view==="friends") renderFriends(); },30000);
}

/* ---------- global announcements ---------- */
function annText(a){
  const it=ITEMS[a.itemId], tn=TIERS[a.tier]?TIERS[a.tier].n:"Rare";
  return `🌍 GLOBAL: ${esc(a.nick)} just rolled ${esc(it?it.name:"?")} (${tn}), ${esc(a.odds)}!<small>on ${esc(a.machine)} · worth ${fmt(+a.value||0)}</small>`;
}
function onAnnouncements(list){
  annList=list.filter(a=>a.tier>=4&&a.tier<=9);
  if(annSeen===null){ annSeen=new Set(annList.map(a=>a.id)); }
  else for(const a of annList.slice().reverse()) if(!annSeen.has(a.id)){ annSeen.add(a.id); showAnn(a); }
  if(view==="leaderboards") renderFeed();
}
function showAnn(a){
  const t=Math.max(4,Math.min(9,a.tier|0)), d=document.createElement("div");
  d.className="ann t"+t; d.innerHTML=annText(a); $("anns").prepend(d);
  while($("anns").children.length>3) $("anns").lastChild.remove();
  setTimeout(()=>d.remove(), t>=8?11000:7000);
  const snd=S.settings.annSound;
  if(t===5&&snd){ tone(220,.4,"sawtooth",.15); tone(330,.5,"sawtooth",.12,.15); }
  if(t===6&&snd) tone(1320,.8,"sine",.12);
  if(t===7&&snd){ [523,659,784,1047].forEach((f,i)=>tone(f,.25,"triangle",.12,i*.08)); }
  if(t>=8){ if(snd) sfx("mystery"); shake(); confetti(160,[TIERS[t].c,"#fff","#000"]); }
}
function renderFeed(){
  $("feed").innerHTML = annList.length ? annList.map(a=>`<div class="t${a.tier}">${annText(a)}<small>${a.at?new Date(a.at).toLocaleString():""}</small></div>`).join("") : '<span class="muted">No rare finds yet. Legendary and rarer items show up here for everyone.</span>';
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
  openModal(`<div style="text-align:center">${avatar(p.avatar||0,96)}<h2 style="margin:10px 0 2px">${pName(p)}</h2>
    <div class="muted">${esc(p.title||"")}</div><div style="margin:6px 0 14px"><span class="on ${isOnline(p)?"yes":""}"></span>${isOnline(p)?"Online":"Offline"}</div></div>
    <div class="kv">${kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">${mine?"":`<button class="btn sm blue" data-tradeuid="${esc(uid)}">Send Trade Invite</button>`}${frBtn}<button class="btn sm" data-close style="margin-left:auto">Close</button></div>`);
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
async function sendInviteTo(p,quiet){
  const say=m=>{ if(!quiet) toast(m); return m; };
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
  G.escrowFinish(S,t["offer"+o],t[o.toLowerCase()+"Nick"],Date.now());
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
  box.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>Trading with ${esc(theirNick)}</h2><button class="btn sm" data-profile="${esc(t[o.toLowerCase()])}">View profile</button></div>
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
  return `<div class="prow">${avatar(p.avatar||0,36)}<div><button class="nk" data-profile="${esc(p.id)}">${pName(p)}</button><span class="sub"><span class="on ${isOnline(p)?"yes":""}"></span>${isOnline(p)?"Online":"Offline"} · ${esc(p.title||"")}</span></div><div class="act">${extra||""}</div></div>`;
}
function tradeBtn(p){ return p.id===net.myUid()?'<span class="muted">You</span>':`<button class="btn sm blue" data-tradeuid="${esc(p.id)}">Trade</button>`; }
async function loadOnlineList(){
  const l=await net.listOnline().catch(()=>null);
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
  ["rebirths","Most rebirths",p=>p.rebirths||0],["collPct","Collection",p=>(p.collPct||0)+"%"],["trades","Most trades",p=>p.trades||0],["earned","Total earned",p=>fmt(p.earned||0)]];
let lbField="money";
$("lbTabs").addEventListener("click",e=>{ const b=e.target.closest("[data-lb]"); if(b){ lbField=b.dataset.lb; renderLB(); } });
async function renderLB(){
  $("lbTabs").innerHTML=LB.map(([k,n])=>`<button data-lb="${k}" aria-pressed="${k===lbField}">${n}</button>`).join("");
  const def=LB.find(x=>x[0]===lbField); $("lbHead").textContent=def[1];
  renderFeed();
  const rows=await net.leaderboard(lbField).catch(()=>null);
  if(lbField!==def[0]) return;
  $("lbBody").innerHTML=!rows?'<tr><td colspan="3" class="muted">Couldn\'t load the leaderboard.</td></tr>':rows.length?rows.map((p,i)=>`<tr class="${p.id===net.myUid()?"me":""}"><td>${i+1}</td><td><span class="on ${isOnline(p)?"yes":""}"></span><button class="nk" data-profile="${esc(p.id)}">${pName(p)}</button></td><td>${def[2](p)}</td></tr>`).join(""):'<tr><td colspan="3" class="muted">No players yet.</td></tr>';
}

/* ---------- settings: online + account ---------- */
$("sAnn").addEventListener("change",e=>{ S.settings.annSound=e.target.checked; save(); });
$("sTrade").addEventListener("change",e=>{ S.settings.tradeFrom=e.target.value; save(); publishNow(); });
function renderAccount(){
  $("sAnn").checked=S.settings.annSound; $("sTrade").value=S.settings.tradeFrom;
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

/* ---------- startup ---------- */
(async()=>{
  const cfg=window.FIREBASE_CONFIG;
  if(!MOCK && !(cfg && cfg.apiKey && !String(cfg.apiKey).includes("PASTE"))){
    $("loadMsg").innerHTML="Firebase isn't set up yet.<br>Paste your config into <b>firebase-config.js</b> (see README).<br>To test without Firebase, add <b>?mock</b> to the address.";
    document.querySelector("#loading .ring").hidden=true; return;
  }
  try{
    net=await import(MOCK?"./net-mock.js?v=6":"./net-firebase.js?v=6");
    $("loadMsg").textContent="Signing in…";
    ME=await net.init();
    await net.serverNow().catch(()=>{});
    $("loadMsg").textContent="Loading your save…";
    const cloud=await net.loadSave().catch(()=>null), local=loadLocal();
    let s=cloud;
    if(local && (!cloud || (local.stats.spins>cloud.stats.spins))) s=local;
    $("loading").hidden=true;
    if(s && s.nick){ S=fix(s); shownMoney=S.money; dirty=true; boot(); }
    else showWelcome();
  }catch(e){ console.error(e); $("loadMsg").textContent="Couldn't connect: "+(e.message||e); document.querySelector("#loading .ring").hidden=true; }
})();

