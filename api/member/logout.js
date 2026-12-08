import { json } from "../_lib.js";
import { clearMemberCookie } from "../_member.js";
export function POST() {
  return json({ ok: true }, 200, { "set-cookie": clearMemberCookie() });
}
