import { handle, readJson, json, fail } from "../_lib.js";
import { requireMember, verifyPassword, hashPassword, checkNewPassword, saveMember, memberCookie } from "../_member.js";

export const POST = handle(async (request) => {
  const m = await requireMember(request);
  const { current, next } = await readJson(request);
  if (!verifyPassword(String(current || ""), m.hash)) return fail(400, "wrong_password");
  checkNewPassword(next);
  m.hash = hashPassword(next);
  m.updated = new Date().toISOString();
  await saveMember(m);
  return json({ ok: true }, 200, { "set-cookie": memberCookie(m) });
});
