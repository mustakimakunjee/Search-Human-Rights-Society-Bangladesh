// Member accounts: storage, sessions and validation.
//
// Member data (names, phones, photos…) is personal data, so it is NEVER written to this
// public GitHub repository. It lives in a Redis database (Upstash, free plan) connected to the
// Vercel project: Vercel → Project → Storage → Create → "Upstash for Redis" → connect.
// That adds these environment variables automatically:
//   KV_REST_API_URL / KV_REST_API_TOKEN   (or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)
//
// Keys:
//   mem:{uid}          member record (JSON, includes password hash)
//   mem:photo:{uid}    member photo (small JPEG data URL)
//   mem:login:{login}  phone / email → uid
//   mem:card:{no}      member number (e.g. SHRSB-0001) → uid
//   mem:all            set of all uids
//   mem:seq            counter for member numbers

import crypto from "node:crypto";
import { HttpError, hashPassword, verifyPassword } from "./_lib.js";

const URL_ = () => (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
const TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const storeConfigured = () => Boolean(URL_() && TOKEN());
export const CARD_PREFIX = process.env.MEMBER_ID_PREFIX || "SHRSB";
const COOKIE = "shrs_member";
const SESSION_DAYS = 30;

/* ---------------- Redis (Upstash REST) ---------------- */
async function call(path, body) {
  if (!storeConfigured()) throw new HttpError(503, "members_not_configured");
  const res = await fetch(URL_() + path, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) { console.error("redis", res.status, j.error); throw new HttpError(502, "Database error"); }
  return j;
}
export async function redis(...cmd) {
  const j = await call("/", cmd);
  if (j.error) throw new HttpError(502, "Database error");
  return j.result;
}
export async function pipeline(cmds) {
  if (!cmds.length) return [];
  const j = await call("/pipeline", cmds);
  return j.map((r) => { if (r.error) throw new HttpError(502, "Database error"); return r.result; });
}

/* ---------------- records ---------------- */
export async function getMember(uid) {
  if (!uid) return null;
  const s = await redis("GET", `mem:${uid}`);
  return s ? JSON.parse(s) : null;
}
export const saveMember = (m) => redis("SET", `mem:${m.uid}`, JSON.stringify(m));
export async function findByLogin(login) {
  const key = normLogin(login);
  if (!key) return null;
  return getMember(await redis("GET", `mem:login:${key}`));
}
export const newUid = () => crypto.randomBytes(9).toString("base64url");

// Phones are stored as 01XXXXXXXXX; emails lower-case.
export function normPhone(v) {
  let d = String(v || "").replace(/[০-৯]/g, (c) => "০১২৩৪৫৬৭৮৯".indexOf(c)).replace(/\D/g, "");
  if (d.startsWith("880")) d = d.slice(2);
  return /^01[3-9]\d{8}$/.test(d) ? d : "";
}
export function normEmail(v) {
  const e = String(v || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120 ? e : "";
}
export function normLogin(v) {
  const s = String(v || "").trim();
  return s.includes("@") ? normEmail(s) : normPhone(s);
}

// What a member may fill in or change themselves.
export const SELF_FIELDS = {
  name: 80, name_bn: 80, father: 80, mother: 80, dob: 10, gender: 12, blood: 4,
  nid: 20, occupation: 80, address: 240, district: 40, upazila: 60, emergency: 40,
};
// What only the admin sets (shown on the ID card).
export const ORG_FIELDS = {
  designation: 80, designation_bn: 80, committee: 120, committee_bn: 120, joined: 10, valid_until: 10, note: 400,
};
export function pick(src, fields) {
  const out = {};
  for (const [k, max] of Object.entries(fields)) {
    if (src[k] === undefined) continue;
    out[k] = String(src[k] ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  }
  return out;
}

// Photo: client sends a JPEG data URL, already resized to about 400px.
export function checkPhoto(p) {
  if (p === "" || p === null) return "";
  if (typeof p !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p)) throw new HttpError(400, "bad_photo");
  if (p.length > 400_000) throw new HttpError(413, "photo_too_large");
  return p;
}

// Never send the password hash to a browser.
export function publicView(m) {
  if (!m) return null;
  const { hash, ...rest } = m;
  return rest;
}

/* ---------------- passwords ---------------- */
export { hashPassword, verifyPassword };
export function checkNewPassword(pw) {
  if (typeof pw !== "string" || pw.length < 8 || pw.length > 200) throw new HttpError(400, "weak_password");
}

/* ---------------- sessions ---------------- */
function key() {
  return crypto.createHash("sha256").update("shrs-member:" + (process.env.SESSION_SECRET || "") + ":" + TOKEN()).digest();
}
const b64 = (b) => Buffer.from(b).toString("base64url");
const fp = (hash) => crypto.createHash("sha256").update(String(hash)).digest("base64url").slice(0, 16);
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${b64(crypto.createHmac("sha256", key()).update(body).digest())}`;
}
function unsign(token) {
  if (!token || !token.includes(".")) return null;
  const [body, mac] = token.split(".");
  const exp = b64(crypto.createHmac("sha256", key()).update(body).digest());
  if (mac.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(exp))) return null;
  try { const d = JSON.parse(Buffer.from(body, "base64url").toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
export function memberCookie(m) {
  const t = sign({ uid: m.uid, pv: fp(m.hash), exp: Date.now() + SESSION_DAYS * 86400e3 });
  return `${COOKIE}=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}
export const clearMemberCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function requireMember(request) {
  if (!storeConfigured()) throw new HttpError(503, "members_not_configured");
  const cookies = Object.fromEntries((request.headers.get("cookie") || "").split(/;\s*/).filter(Boolean).map((c) => {
    const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)];
  }));
  const s = unsign(cookies[COOKIE]);
  if (!s) throw new HttpError(401, "unauthorized");
  const m = await getMember(s.uid);
  if (!m || s.pv !== fp(m.hash)) throw new HttpError(401, "unauthorized");
  return m;
}

/* ---------------- throttling (stored in Redis, works across servers) ---------------- */
export async function throttle(request, bucket, max, minutes) {
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  const k = `mem:rl:${bucket}:${crypto.createHash("sha256").update(ip).digest("base64url").slice(0, 16)}`;
  const [n] = await pipeline([["INCR", k], ["EXPIRE", k, String(minutes * 60), "NX"]]);
  if (n > max) throw new HttpError(429, "too_many_attempts");
  return () => redis("DEL", k);
}

/* ---------------- login index ---------------- */
// Point phone/email at this member; refuse if another member already uses them.
export async function claimLogins(m, prev = {}) {
  const want = [m.phone, m.email].filter(Boolean);
  for (const l of want) {
    const owner = await redis("GET", `mem:login:${l}`);
    if (owner && owner !== m.uid) throw new HttpError(409, l.includes("@") ? "email_taken" : "phone_taken");
  }
  const cmds = want.map((l) => ["SET", `mem:login:${l}`, m.uid]);
  for (const old of [prev.phone, prev.email]) if (old && !want.includes(old)) cmds.push(["DEL", `mem:login:${old}`]);
  await pipeline(cmds);
}

/* ---------------- card verification code ---------------- */
export function verifyCode(m) {
  return crypto.createHmac("sha256", key()).update("card:" + m.uid + ":" + m.member_no).digest("base64url").replace(/[-_]/g, "").slice(0, 8).toUpperCase();
}
