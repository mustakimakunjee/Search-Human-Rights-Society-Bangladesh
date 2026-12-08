import { handle, readJson, json, fail } from "../_lib.js";
import { storeConfigured, requireMember, redis, pipeline, pick, SELF_FIELDS, checkPhoto, normEmail,
  claimLogins, publicView, verifyCode } from "../_member.js";

export const GET = handle(async (request) => {
  if (!storeConfigured()) return json({ configured: false }, 503);
  const m = await requireMember(request);
  const photo = await redis("GET", `mem:photo:${m.uid}`);
  return json({
    configured: true, member: publicView(m), photo: photo || "",
    verify_code: m.status === "active" && m.member_no ? verifyCode(m) : "",
  });
});

export const PUT = handle(async (request) => {
  const m = await requireMember(request);
  if (m.status === "suspended") return fail(403, "account_suspended");
  const body = await readJson(request);
  const prev = { ...m };
  const self = pick(body, SELF_FIELDS);
  if ("name" in self && self.name.length < 2) return fail(400, "name_required");
  Object.assign(m, self);
  if (body.email !== undefined) {
    const email = body.email ? normEmail(body.email) : "";
    if (body.email && !email) return fail(400, "bad_email");
    m.email = email;
  }
  m.updated = new Date().toISOString();
  if (m.email !== prev.email) await claimLogins(m, prev);
  const cmds = [["SET", `mem:${m.uid}`, JSON.stringify(m)]];
  if (body.photo !== undefined) {
    const photo = checkPhoto(body.photo);
    cmds.push(photo ? ["SET", `mem:photo:${m.uid}`, photo] : ["DEL", `mem:photo:${m.uid}`]);
  }
  await pipeline(cmds);
  return json({ ok: true, member: publicView(m) });
});
