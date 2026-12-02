import { handle, readJson, json, fail, configured, getCredentials, verifyPassword, sessionCookie } from "./_lib.js";

const attempts = new Map(); // best-effort throttle per server instance
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const POST = handle(async (request) => {
  if (!configured()) return fail(503, "not_configured");
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  const a = attempts.get(ip) || { n: 0, t: 0 };
  if (a.n >= 8 && Date.now() - a.t < 15 * 60e3) return fail(429, "too_many_attempts");

  const { email, password } = await readJson(request);
  const creds = await getCredentials();
  const ok = typeof email === "string" && typeof password === "string" &&
    email.trim().toLowerCase() === creds.email && verifyPassword(password, creds.hash);

  if (!ok) {
    attempts.set(ip, { n: a.n + 1, t: Date.now() });
    await sleep(800);
    return fail(401, "invalid_login");
  }
  attempts.delete(ip);
  return json({ ok: true, email: creds.email }, 200, { "set-cookie": sessionCookie(creds.email, creds.hash) });
});
