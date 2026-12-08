// Public check of an ID card: needs the member number AND the code printed on the card,
// so nobody can list members by guessing numbers. Shows only what is printed on the card.
import { handle, json, fail } from "../_lib.js";
import { storeConfigured, throttle, redis, getMember, verifyCode } from "../_member.js";

export const GET = handle(async (request) => {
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
});
