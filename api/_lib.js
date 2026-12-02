// Shared helpers for the admin API (Vercel Functions).
//
// Required environment variables (set in Vercel → Project → Settings → Environment Variables):
//   GITHUB_TOKEN         fine-grained GitHub token with "Contents: Read and write" on this repository
//   ADMIN_EMAIL          the admin login email
//   ADMIN_PASSWORD       the first admin password (or ADMIN_PASSWORD_HASH, an scrypt hash
//                        made with `node scripts/hash-password.js "password"`)
//   After the first login, change the password in the admin panel: the new one is stored
//   encrypted in .admin/auth.json and replaces the environment password.
// Optional:
//   SESSION_SECRET       extra secret for signing login sessions
//
// No password, hash or token is ever stored in this repository in readable form.

import crypto from "node:crypto";

export const REPO = process.env.GITHUB_REPO || "mustakimakunjee/Search-Human-Rights-Society-Bangladesh";
export const BRANCH = process.env.GITHUB_BRANCH || "defaultbranch";
const GH_API = process.env.GITHUB_API_URL || "https://api.github.com";
const AUTH_FILE = ".admin/auth.json"; // encrypted password override (written by "change password")
const COOKIE = "shrs_admin";
const SESSION_HOURS = 12;

// Content files the admin panel may read and write.
export const CONTENT_FILES = {
  settings: "src/_data/settings.json",
  global: "src/_data/pages/global.json",
  home: "src/_data/pages/home.json",
  about: "src/_data/pages/about.json",
  work: "src/_data/pages/work.json",
  report: "src/_data/pages/report.json",
  involved: "src/_data/pages/involved.json",
  contact: "src/_data/pages/contact.json",
  news: "src/_data/pages/news.json",
  legal: "src/_data/pages/legal.json",
  strings: "src/_data/strings.json",
};

/* ---------------- responses ---------------- */
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
export const fail = (status, error) => json({ error }, status);

const envSecret = () => (process.env.ADMIN_PASSWORD_HASH || process.env.ADMIN_PASSWORD || "").trim();
export function configured() {
  return Boolean(process.env.GITHUB_TOKEN && process.env.ADMIN_EMAIL && envSecret());
}

// Only accept JSON requests from our own pages (CSRF protection on top of SameSite cookies).
export async function readJson(request) {
  const ct = request.headers.get("content-type") || "";
  if (!ct.includes("application/json")) throw new HttpError(415, "Expected JSON");
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    if (new URL(origin).host !== host) throw new HttpError(403, "Bad origin");
  }
  try { return await request.json(); } catch { throw new HttpError(400, "Invalid JSON"); }
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function handle(fn) {
  return async (request) => {
    try { return await fn(request); }
    catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      console.error(e);
      return fail(500, "Server error");
    }
  };
}

/* ---------------- passwords ---------------- */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
export function verifyPassword(password, stored) {
  try {
    if (String(stored).startsWith("plain$")) {
      return crypto.timingSafeEqual(sha(password), Buffer.from(String(stored).slice(6), "base64"));
    }
    const [algo, N, r, p, saltB64, hashB64] = String(stored).trim().split("$");
    if (algo !== "scrypt") return false;
    const expected = Buffer.from(hashB64, "base64");
    const got = crypto.scryptSync(String(password), Buffer.from(saltB64, "base64"), expected.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(got, expected);
  } catch { return false; }
}

/* ---------------- sessions ---------------- */
function sessionKey() {
  return crypto.createHash("sha256").update("shrs-session:" + (process.env.SESSION_SECRET || "") + ":" + process.env.GITHUB_TOKEN + ":" + envSecret()).digest();
}
const b64url = (buf) => Buffer.from(buf).toString("base64url");
function sign(payload) {
  const body = b64url(JSON.stringify(payload));
  const mac = b64url(crypto.createHmac("sha256", sessionKey()).update(body).digest());
  return `${body}.${mac}`;
}
function unsign(token) {
  if (!token || !token.includes(".")) return null;
  const [body, mac] = token.split(".");
  const expected = b64url(crypto.createHmac("sha256", sessionKey()).update(body).digest());
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    return data.exp > Date.now() ? data : null;
  } catch { return null; }
}
const fingerprint = (hash) => crypto.createHash("sha256").update(String(hash)).digest("base64url").slice(0, 16);

export function sessionCookie(email, passwordHash) {
  const token = sign({ email, pv: fingerprint(passwordHash), exp: Date.now() + SESSION_HOURS * 3600e3 });
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

// Returns the logged-in session, or throws 401.
export async function requireSession(request) {
  if (!configured()) throw new HttpError(503, "not_configured");
  const cookies = Object.fromEntries((request.headers.get("cookie") || "").split(/;\s*/).filter(Boolean).map((c) => {
    const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)];
  }));
  const s = unsign(cookies[COOKIE]);
  if (!s) throw new HttpError(401, "unauthorized");
  const creds = await getCredentials();
  if (s.email !== creds.email || s.pv !== fingerprint(creds.hash)) throw new HttpError(401, "unauthorized");
  return s;
}

/* ---------------- credentials (env + encrypted override) ---------------- */
function authKey() {
  return crypto.createHash("sha256").update("shrs-auth:" + (process.env.SESSION_SECRET || "") + ":" + envSecret()).digest();
}
function encrypt(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", authKey(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}
function decrypt(box) {
  const d = crypto.createDecipheriv("aes-256-gcm", authKey(), Buffer.from(box.iv, "base64"));
  d.setAuthTag(Buffer.from(box.tag, "base64"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, "base64")), d.final()]).toString());
}

export async function getCredentials() {
  const envHash = process.env.ADMIN_PASSWORD_HASH
    ? process.env.ADMIN_PASSWORD_HASH.trim()
    : "plain$" + sha(process.env.ADMIN_PASSWORD.trim()).toString("base64");
  const base = { email: process.env.ADMIN_EMAIL.trim().toLowerCase(), hash: envHash, sha: null };
  const file = await ghGet(AUTH_FILE);
  if (!file) return base;
  try {
    const o = decrypt(JSON.parse(file.text));
    return { email: (o.email || base.email).toLowerCase(), hash: o.hash, sha: file.sha };
  } catch {
    return { ...base, sha: file.sha }; // unreadable (env password changed) → env wins
  }
}
export async function saveCredentials(email, hash, sha) {
  await ghPut(AUTH_FILE, JSON.stringify(encrypt({ email, hash }), null, 2) + "\n", sha, "Update admin login (encrypted)");
}

/* ---------------- GitHub ---------------- */
async function gh(path, init = {}) {
  const res = await fetch(`${GH_API}/repos/${REPO}/${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "shrs-admin",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  return res;
}
export async function ghGet(path) {
  const res = await gh(`contents/${encodeURI(path)}?ref=${encodeURIComponent(BRANCH)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new HttpError(502, `GitHub read failed (${res.status})`);
  const j = await res.json();
  return { sha: j.sha, text: Buffer.from(j.content || "", "base64").toString("utf8") };
}
export async function ghPut(path, content, sha, message, isBase64 = false) {
  const res = await gh(`contents/${encodeURI(path)}`, {
    method: "PUT",
    body: JSON.stringify({
      message,
      branch: BRANCH,
      content: isBase64 ? content : Buffer.from(content, "utf8").toString("base64"),
      ...(sha ? { sha } : {}),
    }),
  });
  if (res.status === 409 || res.status === 422) throw new HttpError(409, "conflict");
  if (!res.ok) throw new HttpError(502, `GitHub write failed (${res.status})`);
  const j = await res.json();
  return { sha: j.content?.sha, commit: j.commit?.sha };
}
