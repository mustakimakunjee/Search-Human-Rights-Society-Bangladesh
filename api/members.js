// Admin: list and manage member accounts (needs the admin login).
import crypto from "node:crypto";
import { handle, readJson, json, fail, requireSession } from "./_lib.js";
import { storeConfigured, redis, pipeline, getMember, pick, SELF_FIELDS, ORG_FIELDS, normPhone, normEmail,
  claimLogins, checkPhoto, hashPassword, newUid, publicView, CARD_PREFIX } from "./_member.js";

const STATUSES = ["pending", "active", "suspended", "rejected"];

export const GET = handle(async (request) => {
  await requireSession(request);
  if (!storeConfigured()) return json({ configured: false });
  const uid = new URL(request.url).searchParams.get("photo");
  if (uid) return json({ photo: (await redis("GET", `mem:photo:${uid}`)) || "" });
  const uids = await redis("SMEMBERS", "mem:all");
  const rows = uids.length ? await redis("MGET", ...uids.map((u) => `mem:${u}`)) : [];
  const members = rows.filter(Boolean).map((s) => publicView(JSON.parse(s)))
    .sort((a, b) => (b.created || "").localeCompare(a.created || ""));
  return json({ configured: true, members, prefix: CARD_PREFIX });
});

async function assignNumber(m) {
  if (m.member_no) return;
  const n = await redis("INCR", "mem:seq");
  m.member_no = `${CARD_PREFIX}-${String(n).padStart(4, "0")}`;
  await redis("SET", `mem:card:${m.member_no}`, m.uid);
}
const today = () => new Date().toISOString().slice(0, 10);
const plusYears = (y) => { const d = new Date(); d.setFullYear(d.getFullYear() + y); return d.toISOString().slice(0, 10); };
const tempPassword = () => crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "x");

export const POST = handle(async (request) => {
  const s = await requireSession(request);
  if (!storeConfigured()) return fail(503, "members_not_configured");
  const body = await readJson(request);
  const { action } = body;

  if (action === "create") {
    const phone = normPhone(body.phone);
    if (!phone) return fail(400, "bad_phone");
    const email = body.email ? normEmail(body.email) : "";
    if (body.email && !email) return fail(400, "bad_email");
    const pw = tempPassword();
    const m = { uid: newUid(), status: "pending", member_no: "", phone, email, ...pick(body, SELF_FIELDS), ...pick(body, ORG_FIELDS),
      hash: hashPassword(pw), created: new Date().toISOString(), updated: new Date().toISOString(), by: s.email };
    if (!m.name) return fail(400, "name_required");
    await claimLogins(m);
    await pipeline([["SET", `mem:${m.uid}`, JSON.stringify(m)], ["SADD", "mem:all", m.uid]]);
    return json({ ok: true, member: publicView(m), temp_password: pw });
  }

  const m = await getMember(body.uid);
  if (!m) return fail(404, "not_found");
  const prev = { ...m };

  if (action === "update") {
    Object.assign(m, pick(body, SELF_FIELDS), pick(body, ORG_FIELDS));
    if (body.phone !== undefined) { const p = normPhone(body.phone); if (!p) return fail(400, "bad_phone"); m.phone = p; }
    if (body.email !== undefined) { const e = body.email ? normEmail(body.email) : ""; if (body.email && !e) return fail(400, "bad_email"); m.email = e; }
    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) return fail(400, "bad_status");
      m.status = body.status;
    }
    if (body.member_no !== undefined && String(body.member_no).trim().toUpperCase() !== m.member_no) {
      const no = String(body.member_no).trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 30);
      if (no) {
        const owner = await redis("GET", `mem:card:${no}`);
        if (owner && owner !== m.uid) return fail(409, "member_no_taken");
        await redis("SET", `mem:card:${no}`, m.uid);
      }
      if (m.member_no) await redis("DEL", `mem:card:${m.member_no}`);
      m.member_no = no;
    }
    if (m.status === "active") {
      await assignNumber(m);
      m.joined ||= today();
      m.valid_until ||= plusYears(2);
    }
    if (m.phone !== prev.phone || m.email !== prev.email) await claimLogins(m, prev);
    if (body.photo !== undefined) {
      const photo = checkPhoto(body.photo);
      await redis(...(photo ? ["SET", `mem:photo:${m.uid}`, photo] : ["DEL", `mem:photo:${m.uid}`]));
    }
    m.updated = new Date().toISOString();
    await redis("SET", `mem:${m.uid}`, JSON.stringify(m));
    return json({ ok: true, member: publicView(m) });
  }

  if (action === "reset_password") {
    const pw = tempPassword();
    m.hash = hashPassword(pw);
    m.updated = new Date().toISOString();
    await redis("SET", `mem:${m.uid}`, JSON.stringify(m));
    return json({ ok: true, temp_password: pw });
  }

  if (action === "delete") {
    await pipeline([
      ["DEL", `mem:${m.uid}`, `mem:photo:${m.uid}`],
      ["SREM", "mem:all", m.uid],
      ...[m.phone, m.email].filter(Boolean).map((l) => ["DEL", `mem:login:${l}`]),
      ...(m.member_no ? [["DEL", `mem:card:${m.member_no}`]] : []),
    ]);
    return json({ ok: true });
  }
  return fail(400, "unknown_action");
});
