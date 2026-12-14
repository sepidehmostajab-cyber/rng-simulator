// Pretend online layer for testing: open index.html?mock in two tabs of the same browser
// and they act like two players. Data lives in this browser's localStorage only.
const P = "mockdb:";
let uid = sessionStorage.getItem("mockuid");
if (!uid){ uid = "u" + Math.random().toString(36).slice(2, 10); sessionStorage.setItem("mockuid", uid); }
const watchers = new Set();
const get = path => { try { const v = localStorage.getItem(P + path); return v ? JSON.parse(v) : null; } catch(e){ return null; } };
const put = (path, v) => { localStorage.setItem(P + path, JSON.stringify(v)); notify(); };
const del = path => { localStorage.removeItem(P + path); notify(); };
const list = col => { const out = []; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k.startsWith(P + col + "/")){ const id = k.slice((P + col + "/").length); if (!id.includes("/")) out.push({ id, ...JSON.parse(localStorage.getItem(k)) }); } } return out; };
function notify(){ for (const w of watchers) w(); }
window.addEventListener("storage", e => { if (e.key && e.key.startsWith(P)) notify(); });
function watch(compute, cb){
  let last = "";
  const run = () => { const v = compute(); const j = JSON.stringify(v); if (j !== last){ last = j; cb(v); } };
  watchers.add(run); setTimeout(run, 0);
  return () => watchers.delete(run);
}
const newId = () => Math.random().toString(36).slice(2, 12);
const now = () => Date.now();
const lag = () => new Promise(r => setTimeout(r, 30));

export const SERVER_TIME = () => now();
export async function init(){ await lag(); return { uid, google: false, email: "" }; }
export const myUid = () => uid;
export async function loadSave(){ const s = get("saves/" + uid); return s ? JSON.parse(s.data) : null; }
export async function writeSave(state){ put("saves/" + uid, { data: JSON.stringify(state), updated: now() }); }
export async function nickOwner(nick){ const s = get("nicknames/" + nick.toLowerCase()); return s ? s.uid : null; }
export async function claimNick(nick, oldNick){
  const cur = get("nicknames/" + nick.toLowerCase());
  if (cur && cur.uid !== uid) return "taken";
  put("nicknames/" + nick.toLowerCase(), { uid, nick });
  if (oldNick && oldNick.toLowerCase() !== nick.toLowerCase()) del("nicknames/" + oldNick.toLowerCase());
  return "ok";
}
export async function publish(pub){ put("users/" + uid, { ...(get("users/" + uid) || {}), ...pub, lastSeen: now() }); }
export async function serverNow(){ return now(); }
export const serverNowSync = () => now();
export async function countOnline(){ return list("users").filter(u => u.lastSeen > now() - 70000).length; }
export async function listOnline(){ return list("users").filter(u => u.lastSeen > now() - 70000).sort((a, b) => b.lastSeen - a.lastSeen); }
export async function getUser(id){ const u = get("users/" + id); return u ? { id, ...u } : null; }
export async function findByNick(nick){ const o = await nickOwner(nick.trim()); return o ? getUser(o) : null; }
export async function searchNick(prefix){ const p = prefix.toLowerCase(); return list("users").filter(u => (u.nickLower || "").startsWith(p)).slice(0, 20); }
export async function leaderboard(field, n = 50){ return list("users").filter(u => u[field] != null).sort((a, b) => (b[field] || 0) - (a[field] || 0)).slice(0, n); }   // like Firestore: profiles without the field are left out
export async function announce(a){ put("announcements/" + newId(), { ...a, uid, at: now() }); }
export function watchAnnouncements(cb){ return watch(() => list("announcements").sort((a, b) => b.at - a.at).slice(0, 40), cb); }
export async function sendInvite(to, fromNick, toNick){ const id = newId(); put("tradeInvites/" + id, { from: uid, to, fromNick, toNick, status: "pending", at: now(), trade: "" }); return id; }
export function watchInvites(cb){ return watch(() => { const all = list("tradeInvites"); return { incoming: all.filter(i => i.to === uid), outgoing: all.filter(i => i.from === uid) }; }, cb); }
export async function setInvite(id, patch){ const c = get("tradeInvites/" + id); if (c) put("tradeInvites/" + id, { ...c, ...patch }); }
export async function deleteInvite(id){ del("tradeInvites/" + id); }
export async function createTrade(a, b, aNick, bNick){
  const id = newId();
  put("trades/" + id, { a, b, members: [a, b], aNick, bNick, offerA: { items: {}, money: 0 }, offerB: { items: {}, money: 0 }, confA: false, confB: false, appliedA: false, appliedB: false, status: "open", created: now(), cdAt: null });
  return id;
}
export function watchTrade(tid, cb){ return watch(() => { const t = get("trades/" + tid); return t ? { id: tid, ...t } : null; }, cb); }
export async function getTrade(tid){ const t = get("trades/" + tid); return t ? { id: tid, ...t } : null; }
export async function updateTrade(tid, patch){ const c = get("trades/" + tid); if (!c) return; const p = { ...patch }; if (p.cdAt === "SERVER") p.cdAt = now(); put("trades/" + tid, { ...c, ...p }); }
export async function finishTrade(tid){ const t = get("trades/" + tid); if (!t || t.status !== "countdown" || !t.confA || !t.confB) return false; put("trades/" + tid, { ...t, status: "done" }); return true; }
export async function myTrades(){ return list("trades").filter(t => t.members.includes(uid)); }
const pairId = (x, y) => [x, y].sort().join("_");
export async function sendFriend(to){ put("friendships/" + pairId(uid, to), { members: [uid, to], from: uid, to, status: "pending", at: now() }); }
export function watchFriends(cb){ return watch(() => list("friendships").filter(f => f.members.includes(uid)), cb); }
export async function acceptFriend(pid){ const c = get("friendships/" + pid); if (c) put("friendships/" + pid, { ...c, status: "accepted" }); }
export async function removeFriend(pid){ del("friendships/" + pid); }
export async function loginGoogle(){ return { ok: false, code: "mock-mode" }; }
export async function switchToGoogle(){ return { ok: false, code: "mock-mode" }; }
export async function signOut(){ sessionStorage.removeItem("mockuid"); }
export async function isAdmin(){ return false; }
export function watchConfig(cb){ return watch(() => get("config/global") || {}, cb); }
export async function setConfig(patch){ put("config/global", { ...(get("config/global") || {}), ...patch }); }
export async function getBan(id){ const b = get("bans/" + (id || uid)); return b ? { id: id || uid, ...b } : null; }
export function watchBan(cb){ return watch(() => get("bans/" + uid), cb); }
export async function setBan(id, untilMs, reason){ put("bans/" + id, { until: untilMs, reason: reason || "", by: uid, at: now() }); }
export async function removeBan(id){ del("bans/" + id); }
export async function sendCmd(id, cmd){ put("inbox/" + id + "/cmds/" + newId(), { ...cmd, by: uid, at: now() }); }
export function watchCmds(cb){ return watch(() => { const out = []; const pre = P + "inbox/" + uid + "/cmds/"; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k.startsWith(pre)) out.push({ id: k.slice(pre.length), ...JSON.parse(localStorage.getItem(k)) }); } return out; }, cb); }
export async function deleteCmd(id){ del("inbox/" + uid + "/cmds/" + id); }
export async function readSave(id){ const s = get("saves/" + id); return s ? JSON.parse(s.data) : null; }
export async function announceMsg(nick, text){ put("announcements/" + newId(), { uid, nick, kind: "msg", text, owner: true, at: now() }); }
export async function sendReport(target, r){ put("reports/" + uid + "_" + target, { ...r, from: uid, target, status: "open", at: now() }); }
export function watchReports(cb){ return watch(() => list("reports").sort((a, b) => b.at - a.at).slice(0, 100), cb); }
export async function deleteReport(id){ del("reports/" + id); }
export async function sendRequest(r){ const id = newId(); put("requests/" + id, { ...r, from: uid, status: "pending", at: now() }); return id; }
export function watchRequests(cb){ return watch(() => list("requests").sort((a, b) => b.at - a.at).slice(0, 10), cb); }
export function watchRequest(id, cb){ return watch(() => { const r = get("requests/" + id); return r ? { id, ...r } : null; }, cb); }
export async function answerRequest(id, status, byNick){ const r = get("requests/" + id); if (!r || r.status !== "pending") return false; put("requests/" + id, { ...r, status, by: byNick }); return true; }
export const rtdbOk = () => true;
export function watchChat(cb){ return watch(() => list("chat").sort((a, b) => a.ts - b.ts).slice(-50), cb); }
export async function sendChat(nick, text){
  const last = get("chatLast/" + uid); if (last && last.ts > now() - 4000) throw new Error("PERMISSION_DENIED");
  put("chat/" + now() + newId(), { uid, nick, text, ts: now() }); put("chatLast/" + uid, { ts: now() });
}
export async function pruneChat(){ for (const c of list("chat")) if (c.ts < now() - 3600000) del("chat/" + c.id); }
export async function getPics(id){ return get("pics/" + id) || {}; }
export async function setPic(kind, dataUrl){ const p = get("pics/" + uid) || {}; if (dataUrl) p[kind] = dataUrl; else delete p[kind]; put("pics/" + uid, p); }
export const isMock = true;
/* presence like the Realtime Database version */
export const saveIsCheap = () => true;
export async function startPresence(info){
  const write = () => put("online/" + uid, { ...info(), ts: now() });
  write(); setInterval(write, 120000);
  window.addEventListener("beforeunload", () => localStorage.removeItem(P + "online/" + uid));
  return write;
}
export function watchOnline(cb){ return watch(() => list("online").map(o => ({ id: o.id, nick: o.nick, avatar: o.avatar, title: o.title, lastSeen: o.ts })), cb); }
