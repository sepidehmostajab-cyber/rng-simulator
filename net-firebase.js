// Online layer: talks to your Firebase project (Firestore + Authentication).
// The game only uses the functions exported at the bottom, so net-mock.js can stand in for testing.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, GoogleAuthProvider, linkWithPopup, signInWithPopup, signInWithCredential, signOut as fbSignOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit,
  onSnapshot, getDocs, runTransaction, serverTimestamp, Timestamp, getCountFromServer }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { getDatabase, ref as rref, push as rpush, set as rset, update as rupdate, remove as rremove, get as rget, onValue as ronValue,
  query as rquery, limitToLast as rlimitToLast, limitToFirst as rlimitToFirst, orderByChild as rorderByChild, endAt as rendAt, serverTimestamp as rnow }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
const app = initializeApp(window.FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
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

/* ---- save ---- */
export async function loadSave(){
  const s = await getDoc(doc(db, "saves", uid));
  if (!s.exists()) return null;
  try { return JSON.parse(s.data().data); } catch(e){ return null; }
}
export async function writeSave(state){
  await setDoc(doc(db, "saves", uid), { data: JSON.stringify(state), updated: serverTimestamp() });
}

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
  } catch(e){ return e.message === "taken" ? "taken" : "error"; }
}

/* ---- public profile + presence ---- */
export async function publish(pub){
  await setDoc(doc(db, "users", uid), { ...pub, lastSeen: serverTimestamp() }, { merge: true });
}
let offset = 0, offsetAt = 0;
export async function serverNow(){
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
export async function leaderboard(field){
  const q = query(collection(db, "users"), orderBy(field, "desc"), limit(50));
  return (await getDocs(q)).docs.map(d => norm(d.id, d.data()));
}

/* ---- global announcements ---- */
export async function announce(a){
  await addDoc(collection(db, "announcements"), { ...a, uid, at: serverTimestamp() });
}
export function watchAnnouncements(cb){
  const q = query(collection(db, "announcements"), orderBy("at", "desc"), limit(40));
  return onSnapshot(q, snap => cb(snap.docs.map(d => norm(d.id, d.data({ serverTimestamps: "estimate" })))));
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
export async function readSave(id){ const s = await getDoc(doc(db, "saves", id)); if (!s.exists()) return null; try { return JSON.parse(s.data().data); } catch(e){ return null; } }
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
const RT = window.FIREBASE_CONFIG.databaseURL && !String(window.FIREBASE_CONFIG.databaseURL).includes("PASTE") ? getDatabase(app) : null;
export const rtdbOk = () => !!RT;
export function watchChat(cb){
  if (!RT) { cb(null); return () => {}; }
  return ronValue(rquery(rref(RT, "chat"), rlimitToLast(50)), s => { const out = []; s.forEach(c => { out.push({ id: c.key, ...c.val() }); }); cb(out); }, () => cb(null));
}
export async function sendChat(nick, text){
  const key = rpush(rref(RT, "chat")).key;
  await rupdate(rref(RT), { ["chat/" + key]: { uid, nick, text, ts: rnow() }, ["chatLast/" + uid]: rnow() });
}
export async function pruneChat(){
  if (!RT) return;
  const s = await rget(rquery(rref(RT, "chat"), rorderByChild("ts"), rendAt(Date.now() - 3600000), rlimitToFirst(40)));
  const jobs = []; s.forEach(c => { jobs.push(rremove(rref(RT, "chat/" + c.key)).catch(() => {})); }); await Promise.all(jobs);
}
export async function getPics(id){ if (!RT) return {}; const s = await rget(rref(RT, "pics/" + id)); return s.exists() ? s.val() : {}; }
export async function setPic(kind, dataUrl){ if (!RT) throw new Error("no-rtdb"); if (dataUrl) await rset(rref(RT, "pics/" + uid + "/" + kind), dataUrl); else await rremove(rref(RT, "pics/" + uid + "/" + kind)); }
export const isMock = false;
