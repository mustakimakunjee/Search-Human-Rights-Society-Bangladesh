import { handle, json, fail, readJson, requireSession, getCredentials, verifyPassword, hashPassword, saveCredentials, sessionCookie } from "./_lib.js";

export const POST = handle(async (request) => {
  await requireSession(request);
  const { current, next, email } = await readJson(request);
  const creds = await getCredentials();
  if (!verifyPassword(current, creds.hash)) return fail(403, "wrong_password");
  if (typeof next !== "string" || next.length < 10) return fail(400, "weak_password");
  const newEmail = typeof email === "string" && email.includes("@") ? email.trim().toLowerCase() : creds.email;
  const hash = hashPassword(next);
  await saveCredentials(newEmail, hash, creds.sha);
  return json({ ok: true, email: newEmail }, 200, { "set-cookie": sessionCookie(newEmail, hash) });
});
