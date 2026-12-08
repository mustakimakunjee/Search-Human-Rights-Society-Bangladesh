import { handle, readJson, json, fail } from "../_lib.js";
import { storeConfigured, throttle, findByLogin, verifyPassword, memberCookie, publicView } from "../_member.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const POST = handle(async (request) => {
  if (!storeConfigured()) return fail(503, "members_not_configured");
  const reset = await throttle(request, "login", 10, 15);
  const { login, password } = await readJson(request);
  const m = typeof password === "string" ? await findByLogin(login) : null;
  if (!m || !verifyPassword(password, m.hash)) { await sleep(700); return fail(401, "invalid_login"); }
  if (m.status === "rejected") return fail(403, "account_rejected");
  await reset();
  return json({ ok: true, member: publicView(m) }, 200, { "set-cookie": memberCookie(m) });
});
