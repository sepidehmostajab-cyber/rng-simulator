// Online layer: talks to your Firebase project (Firestore + Authentication).
// The game only uses the functions exported at the bottom, so net-mock.js can stand in for testing.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, GoogleAuthProvider, linkWithPopup, signInWithPopup, signInWithCredential, signOut as fbSignOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit,
  onSnapshot, getDocs, runTransaction, serverTimestamp, Timestamp, getCountFromServer }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { getDatabase, ref as rref, push as rpush, set as rset, update as rupdate, remove as rremove, get as rget, onValue as ronValue,
  query as rquery, limitToLast as rlimitToLast, onDisconnect as ronDisconnect, limitToFirst as rlimitToFirst, orderByChild as rorderByChild, endAt as rendAt, serverTimestamp as rnow }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
const app = initializeApp(window.FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const RT = window.FIREBASE_CONFIG.databaseURL && !String(window.FIREBASE_CONFIG.databaseURL).includes("PASTE") ? getDatabase(app) : null;
let uid = null;

export const SERVER_TIME = () => serverTimestamp();
const ms = v => (v && typeof v.toMillis === "function") ? v.toMillis() : (typeof v === "number" ? v : 0);
function norm(id, d){
  const o = { id, ...d };
  for (const k of ["at","lastSeen","cdAt","created","until"]) if (k in o) o[k] = ms(o[k]);
  return o;
}

export async function init(){
  const user = await new Promise(res => { const u = onAuthStateChanged(auth, x => { u(); res(x); }); });
  if (!user) await signInAnonymously(auth);
  uid = auth.currentUser.uid;
  return who();
}
function who(){
  const u = auth.currentUser;
  const google = u.providerData.find(p => p.providerId === "google.com");
  return { uid: u.uid, google: !!google, email: google ? google.email : "" };
}
export const myUid = () => uid;

/* ---- save ----
   Saves now live in the Realtime Database (no daily write limit).
   Old saves in Firestore are still read once, so nobody loses progress. */
let rtSaveOk = true;
export async function loadSave(){
  if (RT){ try { const s = await rget(rref(RT, "saves/" + uid)); if (s.exists()) return JSON.parse(s.val().data); } catch(e){} }
  const s = await getDoc(doc(db, "saves", uid));
  if (!s.exists()) return null;
  try { return JSON.parse(s.data().data); } catch(e){ return null; }
}
export async function writeSave(state){
  if (RT && rtSaveOk){
    try { await rset(rref(RT, "saves/" + uid), { data: JSON.stringify(state), updated: rnow() }); return; }
    catch(e){ if (String(e && (e.code || e.message)).toLowerCase().includes("permission")) rtSaveOk = false; else throw e; }
  }
  await setDoc(doc(db, "saves", uid), { data: JSON.stringify(state), updated: serverTimestamp() });
}
export const saveIsCheap = () => !!(RT && rtSaveOk);

/* ---- nicknames (one document per nickname makes names unique) ---- */
export async function nickOwner(nick){
  const s = await getDoc(doc(db, "nicknames", nick.toLowerCase()));
  return s.exists() ? s.data().uid : null;
}
export async function claimNick(nick, oldNick){
  const ref = doc(db, "nicknames", nick.toLowerCase());
  try {
    await runTransaction(db, async tx => {
      const s = await tx.get(ref);
      if (s.exists() && s.data().uid !== uid) throw new Error("taken");
      tx.set(ref, { uid, nick });
      if (oldNick && oldNick.toLowerCase() !== nick.toLowerCase()) tx.delete(doc(db, "nicknames", oldNick.toLowerCase()));
    });
    return "ok";
  } catch(e){
    if (e.message === "taken") return "taken";
    console.warn("claimNick", e);
    return String(e && e.code || "").includes("resource-exhausted") ? "full" : "error";
  }
}

/* ---- public profile + presence ---- */
export async function publish(pub){
  await setDoc(doc(db, "users", uid), { ...pub, lastSeen: serverTimestamp() }, { merge: true });
}
let offset = 0, offsetAt = 0;
let rtOffset = false;
export async function serverNow(){
  if (RT && !rtOffset){ rtOffset = true; ronValue(rref(RT, ".info/serverTimeOffset"), x => { offset = x.val() || 0; offsetAt = Date.now(); }); await new Promise(r => setTimeout(r, 300)); }
  if (RT) return Date.now() + offset;
  if (Date.now() - offsetAt > 600000){
    const ref = doc(db, "time", uid);
    await setDoc(ref, { t: serverTimestamp() });
    const s = await getDoc(ref);
    offset = ms(s.data().t) - Date.now(); offsetAt = Date.now();
  }
  return Date.now() + offset;
}
export const serverNowSync = () => Date.now() + offset;
const ONLINE_MS = 70000;
export async function countOnline(){
  const q = query(collection(db, "users"), where("lastSeen", ">", Timestamp.fromMillis(serverNowSync() - ONLINE_MS)));
  return (await getCountFromServer(q)).data().count;
}
export async function listOnline(){
  const q = query(collection(db, "users"), where("lastSeen", ">", Timestamp.fromMillis(serverNowSync() - ONLINE_MS)), orderBy("lastSeen", "desc"), limit(50));
  return (await getDocs(q)).docs.map(d => norm(d.id, d.data()));
}
export async function getUser(id){
  const s = await getDoc(doc(db, "users", id));
  return s.exists() ? norm(s.id, s.data()) : null;
}
export async function findByNick(nick){
  const owner = await nickOwner(nick.trim());
  return owner ? getUser(owner) : null;
}
export async function searchNick(prefix){
  const p = prefix.toLowerCase();
  const q = query(collection(db, "users"), orderBy("nickLower"), where("nickLower", ">=", p), where("nickLower", "<=", p + ""), limit(20));
  return (await getDocs(q)).docs.map(d => norm(d.id, d.data()));
}
export async function leaderboard(field, n = 55){
  const q = query(collection(db, "users"), orderBy(field, "desc"), limit(n));
  return (await getDocs(q)).docs.map(d => norm(d.id, d.data()));
}

/* ---- global announcements ----
   Rare finds go through the Realtime Database (Firestore charged one read per player per find,
   which used up the free daily limit fast). Owner messages stay in Firestore. */
let rtAnnOk = true;
export async function announce(a){
  if (RT && rtAnnOk){
    try {
      const key = rpush(rref(RT, "ann")).key;
      await rupdate(rref(RT), { ["ann/" + key]: { ...a, uid, at: rnow() }, ["annLast/" + uid]: rnow() });
      return;
    } catch(e){ if (String(e && (e.code || e.message)).toLowerCase().includes("permission")) rtAnnOk = false; else throw e; }
  }
  await addDoc(collection(db, "announcements"), { ...a, uid, at: serverTimestamp() });
}
export function watchAnnouncements(cb, opts = {}){
  // opts.msgsOnly (CrazyGames version): only owner messages, no rare-find announcements
  const useRT = RT && !opts.msgsOnly;
  let fs = [], rt = [], gotFs = false, gotRt = !useRT;
  setTimeout(() => { gotFs = gotRt = true; fire(); }, 6000);
  const fire = () => gotFs && gotRt && cb(fs.concat(rt).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 40));
  const q = query(collection(db, "announcements"), orderBy("at", "desc"), limit(opts.msgsOnly ? 5 : RT ? 10 : 40));
  const u1 = onSnapshot(q, snap => { fs = snap.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" }))); gotFs = true; fire(); }, () => { gotFs = true; fire(); });
  let u2 = () => {};
  if (useRT) u2 = ronValue(rquery(rref(RT, "ann"), rlimitToLast(40)), s => { const out = []; s.forEach(c => { out.push({ id: "r" + c.key, ...c.val() }); }); rt = out; gotRt = true; fire(); }, () => { gotRt = true; fire(); });
  if (useRT) setTimeout(() => pruneOld("ann", 3600000), 15000);
  return () => { u1(); u2(); };
}
async function pruneOld(path, age, field = "ts"){
  try {
    const s = await rget(rquery(rref(RT, path), rorderByChild(field), rendAt(Date.now() - age), rlimitToFirst(40)));
    const jobs = []; s.forEach(c => { jobs.push(rremove(rref(RT, path + "/" + c.key)).catch(() => {})); }); await Promise.all(jobs);
  } catch(e){}
}

/* ---- who is online (Realtime Database presence: disappears by itself when the tab closes) ---- */
export async function startPresence(info){
  if (!RT) return false;
  const me = rref(RT, "online/" + uid);
  const write = () => rset(me, { ...info(), ts: rnow() });
  try { await write(); } catch(e){ return false; }
  ronValue(rref(RT, ".info/connected"), c => { if (c.val() === true){ ronDisconnect(me).remove().catch(() => {}); write().catch(() => {}); } });
  setInterval(() => write().catch(() => {}), 120000);
  setTimeout(() => pruneOld("online", 600000), 20000);
  return () => write().catch(() => {});
}
export function watchOnline(cb){
  if (!RT) return null;
  return ronValue(rref(RT, "online"), s => {
    const out = []; s.forEach(c => { const v = c.val() || {}; out.push({ id: c.key, nick: v.nick, avatar: v.avatar, title: v.title, lastSeen: v.ts || 0 }); });
    cb(out);
  }, () => cb(null));
}

/* ---- trade invites ---- */
export async function sendInvite(to, fromNick, toNick){
  const r = await addDoc(collection(db, "tradeInvites"), { from: uid, to, fromNick, toNick, status: "pending", at: serverTimestamp(), trade: "" });
  return r.id;
}
export function watchInvites(cb){
  let inc = [], out = [];
  const fire = () => cb({ incoming: inc, outgoing: out });
  const u1 = onSnapshot(query(collection(db, "tradeInvites"), where("to", "==", uid)), s => { inc = s.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" }))); fire(); });
  const u2 = onSnapshot(query(collection(db, "tradeInvites"), where("from", "==", uid)), s => { out = s.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" }))); fire(); });
  return () => { u1(); u2(); };
}
export async function setInvite(id, patch){ await updateDoc(doc(db, "tradeInvites", id), patch); }
export async function deleteInvite(id){ await deleteDoc(doc(db, "tradeInvites", id)); }

/* ---- trades ---- */
const emptyOffer = () => ({ items: {}, money: 0 });
export async function createTrade(a, b, aNick, bNick){
  const r = await addDoc(collection(db, "trades"), { a, b, members: [a, b], aNick, bNick, offerA: emptyOffer(), offerB: emptyOffer(),
    confA: false, confB: false, appliedA: false, appliedB: false, status: "open", created: serverTimestamp(), cdAt: null });
  return r.id;
}
export function watchTrade(tid, cb){
  return onSnapshot(doc(db, "trades", tid), s => cb(s.exists() ? norm(s.id, s.data({ serverTimestamps: "estimate" })) : null));
}
export async function getTrade(tid){
  const s = await getDoc(doc(db, "trades", tid));
  return s.exists() ? norm(s.id, s.data()) : null;
}
export async function updateTrade(tid, patch){
  const p = { ...patch }; if (p.cdAt === "SERVER") p.cdAt = serverTimestamp();
  await updateDoc(doc(db, "trades", tid), p);
}
export async function finishTrade(tid){
  const ref = doc(db, "trades", tid);
  return runTransaction(db, async tx => {
    const s = await tx.get(ref); const t = s.data();
    if (!t || t.status !== "countdown" || !t.confA || !t.confB) return false;
    tx.update(ref, { status: "done" }); return true;
  });
}
export async function myTrades(){
  const q = query(collection(db, "trades"), where("members", "array-contains", uid), limit(100));
  return (await getDocs(q)).docs.map(d => norm(d.id, d.data()));
}

/* ---- friends ---- */
const pairId = (x, y) => [x, y].sort().join("_");
export async function sendFriend(to){
  await setDoc(doc(db, "friendships", pairId(uid, to)), { members: [uid, to], from: uid, to, status: "pending", at: serverTimestamp() });
}
export function watchFriends(cb){
  return onSnapshot(query(collection(db, "friendships"), where("members", "array-contains", uid)), s => cb(s.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" })))));
}
export async function acceptFriend(pid){ await updateDoc(doc(db, "friendships", pid), { status: "accepted" }); }
export async function removeFriend(pid){ await deleteDoc(doc(db, "friendships", pid)); }

/* ---- Google sign-in (account recovery on other devices) ---- */
// Log in with Google: first try to attach Google to THIS account (keeps your progress).
// If that Google account already has its own game, remember it so the player can choose to switch.
let pendingCred = null;
export async function loginGoogle(){
  try { await linkWithPopup(auth.currentUser, new GoogleAuthProvider()); return { ok: true, ...who() }; }
  catch(e){
    if (e.code === "auth/credential-already-in-use" || e.code === "auth/email-already-in-use"){
      pendingCred = GoogleAuthProvider.credentialFromError(e); return { ok: false, code: "has-game" };
    }
    return { ok: false, code: e.code || "error" };
  }
}
export async function switchToGoogle(){
  try {
    if (pendingCred) await signInWithCredential(auth, pendingCred);
    else await signInWithPopup(auth, new GoogleAuthProvider());
    return { ok: true };
  } catch(e){ return { ok: false, code: e.code || "error" }; }
}
export async function signOut(){ await fbSignOut(auth); }
/* ---- owner / admin ---- */
export async function isAdmin(){ return false; } // owners are decided by nickname in app.js
export function watchConfig(cb){ return onSnapshot(doc(db, "config", "global"), s => cb(s.exists() ? s.data() : {}), () => cb({})); }
export async function setConfig(patch){ await setDoc(doc(db, "config", "global"), patch, { merge: true }); }
export async function getBan(id){ const s = await getDoc(doc(db, "bans", id || uid)); return s.exists() ? norm(s.id, s.data()) : null; }
export function watchBan(cb){ return onSnapshot(doc(db, "bans", uid), s => cb(s.exists() ? norm(s.id, s.data()) : null), () => {}); }
export async function setBan(id, untilMs, reason){ await setDoc(doc(db, "bans", id), { until: Timestamp.fromMillis(untilMs), reason: reason || "", by: uid, at: serverTimestamp() }); }
export async function removeBan(id){ await deleteDoc(doc(db, "bans", id)); }
export async function sendCmd(id, cmd){ await addDoc(collection(db, "inbox", id, "cmds"), { ...cmd, by: uid, at: serverTimestamp() }); }
export function watchCmds(cb){ return onSnapshot(collection(db, "inbox", uid, "cmds"), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => {}); }
export async function deleteCmd(id){ await deleteDoc(doc(db, "inbox", uid, "cmds", id)); }
export async function readSave(id){
  if (RT){ try { const r = await rget(rref(RT, "saves/" + id)); if (r.exists()) return JSON.parse(r.val().data); } catch(e){} }
  const s = await getDoc(doc(db, "saves", id)); if (!s.exists()) return null; try { return JSON.parse(s.data().data); } catch(e){ return null; } }
export async function announceMsg(nick, text){ await addDoc(collection(db, "announcements"), { uid, nick, kind: "msg", text, owner: true, at: serverTimestamp() }); }
/* ---- reports ---- */
export async function sendReport(target, r){ await setDoc(doc(db, "reports", uid + "_" + target), { ...r, from: uid, target, status: "open", at: serverTimestamp() }); }
export function watchReports(cb){ return onSnapshot(query(collection(db, "reports"), orderBy("at", "desc"), limit(100)), s => cb(s.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" })))), () => cb([])); }
export async function deleteReport(id){ await deleteDoc(doc(db, "reports", id)); }
/* ---- co-owner requests (owners must accept) ---- */
export async function sendRequest(r){ const ref = await addDoc(collection(db, "requests"), { ...r, from: uid, status: "pending", at: serverTimestamp() }); return ref.id; }
export function watchRequests(cb){ return onSnapshot(query(collection(db, "requests"), orderBy("at", "desc"), limit(10)), s => cb(s.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" })))), () => {}); }
export function watchRequest(id, cb){ return onSnapshot(doc(db, "requests", id), s => cb(s.exists() ? norm(s.id, s.data({ serverTimestamps: "estimate" })) : null), () => {}); }
export async function answerRequest(id, status, byNick){
  const ref = doc(db, "requests", id);
  return runTransaction(db, async tx => { const s = await tx.get(ref); if (!s.exists() || s.data().status !== "pending") return false; tx.update(ref, { status, by: byNick }); return true; });
}
/* ---- Realtime Database: global chat + profile pictures (no daily write limit) ---- */
export const rtdbOk = () => !!RT;
export function watchChat(cb){
  if (!RT) { cb(null); return () => {}; }
  return ronValue(rquery(rref(RT, "chat"), rlimitToLast(50)), s => { const out = []; s.forEach(c => { out.push({ id: c.key, ...c.val() }); }); cb(out); }, () => cb(null));
}
export async function sendChat(nick, text){
  const key = rpush(rref(RT, "chat")).key;
  await rupdate(rref(RT), { ["chat/" + key]: { uid, nick, text, ts: rnow() }, ["chatLast/" + uid]: rnow() });
}
export async function pruneChat(){ if (RT) await pruneOld("chat", 3600000); }
export async function getPics(id){ if (!RT) return {}; const s = await rget(rref(RT, "pics/" + id)); return s.exists() ? s.val() : {}; }
export async function setPic(kind, dataUrl){ if (!RT) throw new Error("no-rtdb"); if (dataUrl) await rset(rref(RT, "pics/" + uid + "/" + kind), dataUrl); else await rremove(rref(RT, "pics/" + uid + "/" + kind)); }
export const isMock = false;
