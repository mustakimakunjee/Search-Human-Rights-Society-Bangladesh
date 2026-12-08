import { handle, readJson, json, fail } from "../_lib.js";
import { storeConfigured, throttle, normPhone, normEmail, pick, SELF_FIELDS, checkPhoto, checkNewPassword,
  hashPassword, newUid, claimLogins, saveMember, pipeline, memberCookie, publicView } from "../_member.js";

export const POST = handle(async (request) => {
  if (!storeConfigured()) return fail(503, "members_not_configured");
  await throttle(request, "reg", 5, 60);
  const body = await readJson(request);
  const phone = normPhone(body.phone);
  const email = body.email ? normEmail(body.email) : "";
  if (!phone) return fail(400, "bad_phone");
  if (body.email && !email) return fail(400, "bad_email");
  checkNewPassword(body.password);
  const self = pick(body, SELF_FIELDS);
  if (!self.name || self.name.length < 2) return fail(400, "name_required");
  const photo = checkPhoto(body.photo ?? "");

  const m = {
    uid: newUid(), status: "pending", member_no: "", phone, email, ...self,
    hash: hashPassword(body.password), created: new Date().toISOString(), updated: new Date().toISOString(),
  };
  await claimLogins(m);
  await pipeline([
    ["SET", `mem:${m.uid}`, JSON.stringify(m)],
    ["SADD", "mem:all", m.uid],
    ...(photo ? [["SET", `mem:photo:${m.uid}`, photo]] : []),
  ]);
  return json({ ok: true, member: publicView(m) }, 201, { "set-cookie": memberCookie(m) });
});
