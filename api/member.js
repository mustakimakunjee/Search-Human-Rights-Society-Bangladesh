// Member portal API, one function (the Vercel free plan allows at most 12 functions).
// Routes: /api/member?a=register|login|logout|me|password|verify
import { handle, readJson, json, fail, HttpError } from "./_lib.js";
import { storeConfigured, throttle, normPhone, normEmail, pick, SELF_FIELDS, checkPhoto, checkNewPassword,
  hashPassword, verifyPassword, newUid, claimLogins, saveMember, pipeline, redis, getMember, findByLogin,
  memberCookie, clearMemberCookie, requireMember, publicView, verifyCode } from "./_member.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const action = (request) => new URL(request.url).searchParams.get("a") || "";

/* ---------- GET ---------- */
async function me(request) {
  if (!storeConfigured()) return json({ configured: false }, 503);
  const m = await requireMember(request);
  const photo = await redis("GET", `mem:photo:${m.uid}`);
  return json({
    configured: true, member: publicView(m), photo: photo || "",
    verify_code: m.status === "active" && m.member_no ? verifyCode(m) : "",
  });
}

// Public check of an ID card: needs the member number AND the code printed on the card,
// so nobody can list members by guessing numbers. Shows only what is printed on the card.
async function verify(request) {
  if (!storeConfigured()) return fail(503, "members_not_configured");
  await throttle(request, "verify", 30, 10);
  const q = new URL(request.url).searchParams;
  const no = String(q.get("id") || "").trim().toUpperCase().slice(0, 30);
  const code = String(q.get("code") || "").trim().toUpperCase().slice(0, 12);
  const m = no ? await getMember(await redis("GET", `mem:card:${no}`)) : null;
  if (!m || !code || verifyCode(m) !== code) return json({ valid: false }, 404);
  const expired = m.valid_until && m.valid_until < new Date().toISOString().slice(0, 10);
  return json({
    valid: m.status === "active" && !expired, status: expired ? "expired" : m.status,
    member_no: m.member_no, name: m.name, name_bn: m.name_bn,
    designation: m.designation, designation_bn: m.designation_bn,
    committee: m.committee, committee_bn: m.committee_bn, valid_until: m.valid_until,
  });
}

/* ---------- POST ---------- */
async function register(request) {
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
}

async function login(request) {
  if (!storeConfigured()) return fail(503, "members_not_configured");
  const reset = await throttle(request, "login", 10, 15);
  const { login: id, password } = await readJson(request);
  const m = typeof password === "string" ? await findByLogin(id) : null;
  if (!m || !verifyPassword(password, m.hash)) { await sleep(700); return fail(401, "invalid_login"); }
  if (m.status === "rejected") return fail(403, "account_rejected");
  await reset();
  return json({ ok: true, member: publicView(m) }, 200, { "set-cookie": memberCookie(m) });
}

async function changePassword(request) {
  const m = await requireMember(request);
  const { current, next } = await readJson(request);
  if (!verifyPassword(String(current || ""), m.hash)) return fail(400, "wrong_password");
  checkNewPassword(next);
  m.hash = hashPassword(next);
  m.updated = new Date().toISOString();
  await saveMember(m);
  return json({ ok: true }, 200, { "set-cookie": memberCookie(m) });
}

/* ---------- PUT: update own profile ---------- */
async function updateMe(request) {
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
}

export const GET = handle(async (request) => {
  const a = action(request);
  if (a === "me") return me(request);
  if (a === "verify") return verify(request);
  throw new HttpError(404, "not_found");
});
export const POST = handle(async (request) => {
  const a = action(request);
  if (a === "register") return register(request);
  if (a === "login") return login(request);
  if (a === "logout") return json({ ok: true }, 200, { "set-cookie": clearMemberCookie() });
  if (a === "password") return changePassword(request);
  throw new HttpError(404, "not_found");
});
export const PUT = handle(async (request) => {
  if (action(request) === "me") return updateMe(request);
  throw new HttpError(404, "not_found");
});
